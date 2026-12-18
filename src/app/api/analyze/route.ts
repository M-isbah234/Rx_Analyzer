import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { extractPrescriptionFromImage } from "@/lib/gemini";
import { checkSafety } from "@/lib/safety";
import {
  createClient,
  createStorageClient,
  isServerSupabaseConfigured,
} from "@/lib/supabase/server";
import { SAFETY_DISCLAIMER } from "@/lib/types";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const BUCKET = "prescriptions";
const SIGNED_URL_TTL = 3600;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      {
        detail:
          "Supabase is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.",
      },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { detail: "Authentication required. Please log in." },
      { status: 401 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { detail: "Expected multipart/form-data with a 'file' field." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { detail: "Missing uploaded image file." },
      { status: 400 }
    );
  }

  const rawMime = (file.type || "").toLowerCase();
  if (!(rawMime in MIME_TO_EXT)) {
    return NextResponse.json(
      {
        detail:
          "Unsupported file type. Please upload a JPEG, PNG, or WEBP image.",
      },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    return NextResponse.json(
      { detail: "Uploaded file is empty." },
      { status: 400 }
    );
  }
  if (arrayBuffer.byteLength > MAX_BYTES) {
    return NextResponse.json(
      { detail: "File exceeds the 10 MB maximum upload size." },
      { status: 413 }
    );
  }

  const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const ext = MIME_TO_EXT[rawMime];
  const imageBytes = new Uint8Array(arrayBuffer);

  // 1. Extract structured medicines via Google Gemini Vision (@google/genai + zod)
  let extracted: Awaited<ReturnType<typeof extractPrescriptionFromImage>>;
  try {
    extracted = await extractPrescriptionFromImage(imageBytes, normalizedMime);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gemini Vision extraction failed.";
    const status = message.includes("GEMINI_API_KEY") ? 503 : 502;
    return NextResponse.json({ detail: message }, { status });
  }

  // 2. Upload image to private Supabase Storage under {user_id}/{uuid}.{ext}
  const storageClient = await createStorageClient();
  const imagePath = `${user.id}/${randomUUID()}.${ext}`;

  const { error: uploadError } = await storageClient.storage
    .from(BUCKET)
    .upload(imagePath, imageBytes, {
      contentType: normalizedMime,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      {
        detail: `Failed to upload prescription image to storage: ${uploadError.message}`,
      },
      { status: 502 }
    );
  }

  // 3. Persist prescription and medicines rows in PostgreSQL
  const hasFlaggedItems = extracted.medicines.some(
    (m) => m.confidence === "please_confirm"
  );

  const { data: rxRow, error: rxError } = await supabase
    .from("prescriptions")
    .insert({
      user_id: user.id,
      image_path: imagePath,
      medicine_count: extracted.medicines.length,
      has_flagged_items: hasFlaggedItems,
      raw_result: extracted.rawResult,
    })
    .select("*")
    .single();

  if (rxError || !rxRow) {
    await storageClient.storage.from(BUCKET).remove([imagePath]);
    return NextResponse.json(
      {
        detail: `Failed to save prescription record: ${
          rxError?.message ?? "Unknown error"
        }`,
      },
      { status: 500 }
    );
  }

  let savedMedicines = extracted.medicines;
  if (extracted.medicines.length > 0) {
    const medicineRows = extracted.medicines.map((med) => ({
      prescription_id: rxRow.id,
      user_id: user.id,
      drug: med.drug,
      dose: med.dose,
      frequency: med.frequency,
      duration: med.duration,
      instructions: med.instructions,
      is_prn: med.is_prn,
      plain_english: med.plain_english,
      plain_urdu: med.plain_urdu,
      confidence: med.confidence,
      warning: med.warning,
      suggested_times: med.suggested_times,
    }));

    const { data: medData, error: medError } = await supabase
      .from("medicines")
      .insert(medicineRows)
      .select("*");

    if (medError) {
      await supabase.from("prescriptions").delete().eq("id", rxRow.id);
      await storageClient.storage.from(BUCKET).remove([imagePath]);
      return NextResponse.json(
        { detail: `Failed to save medicine rows: ${medError.message}` },
        { status: 500 }
      );
    }
    if (medData) {
      savedMedicines = medData;
    }
  }

  // 4. Generate short-lived signed URL
  const { data: signedData } = await storageClient.storage
    .from(BUCKET)
    .createSignedUrl(imagePath, SIGNED_URL_TTL);

  // 5. Run automatic allergy & drug-interaction safety check
  let safetyWarnings: ReturnType<typeof checkSafety> = [];
  try {
    const { data: allergyRows } = await supabase
      .from("user_allergies")
      .select("allergen")
      .eq("user_id", user.id);

    const savedAllergies = (allergyRows ?? []).map((r) => String(r.allergen));
    safetyWarnings = checkSafety(
      extracted.medicines.map((m) => m.drug),
      savedAllergies
    );
  } catch {
    safetyWarnings = [];
  }

  return NextResponse.json(
    {
      id: rxRow.id,
      user_id: rxRow.user_id,
      image_path: rxRow.image_path,
      signed_url: signedData?.signedUrl ?? null,
      created_at: rxRow.created_at,
      medicine_count: rxRow.medicine_count,
      has_flagged_items: rxRow.has_flagged_items,
      medicines: savedMedicines,
      safety_warnings: safetyWarnings,
      notes: extracted.notes,
      disclaimer: SAFETY_DISCLAIMER,
    },
    { status: 201 }
  );
}

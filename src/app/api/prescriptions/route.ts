import { NextResponse } from "next/server";
import {
  createClient,
  createStorageClient,
  isServerSupabaseConfigured,
} from "@/lib/supabase/server";
import { SAFETY_DISCLAIMER, type MedicineItem } from "@/lib/types";

const BUCKET = "prescriptions";
const SIGNED_URL_TTL = 3600;

export async function GET() {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { detail: "Supabase is not configured yet." },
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
      { detail: "Authentication required." },
      { status: 401 }
    );
  }

  const { data: prescriptions, error: rxError } = await supabase
    .from("prescriptions")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (rxError) {
    return NextResponse.json(
      { detail: `Failed to load prescription history: ${rxError.message}` },
      { status: 500 }
    );
  }

  if (!prescriptions || prescriptions.length === 0) {
    return NextResponse.json([]);
  }

  const rxIds = prescriptions.map((r) => r.id);
  const { data: meds, error: medError } = await supabase
    .from("medicines")
    .select("*")
    .eq("user_id", user.id)
    .in("prescription_id", rxIds);

  if (medError) {
    return NextResponse.json(
      { detail: `Failed to load medicines: ${medError.message}` },
      { status: 500 }
    );
  }

  const medsByRx = new Map<string, MedicineItem[]>();
  for (const med of meds ?? []) {
    const list = medsByRx.get(med.prescription_id) ?? [];
    list.push(med as MedicineItem);
    medsByRx.set(med.prescription_id, list);
  }

  const storageClient = await createStorageClient();
  const items = await Promise.all(
    prescriptions.map(async (row) => {
      let signedUrl: string | null = null;
      if (row.image_path) {
        const { data: signedData } = await storageClient.storage
          .from(BUCKET)
          .createSignedUrl(row.image_path, SIGNED_URL_TTL);
        signedUrl = signedData?.signedUrl ?? null;
      }

      const rawNotes =
        row.raw_result &&
        typeof row.raw_result === "object" &&
        "notes" in row.raw_result
          ? row.raw_result.notes
          : null;

      return {
        id: row.id,
        user_id: row.user_id,
        image_path: row.image_path,
        signed_url: signedUrl,
        created_at: row.created_at,
        medicine_count: row.medicine_count ?? 0,
        has_flagged_items: Boolean(row.has_flagged_items),
        medicines: medsByRx.get(row.id) ?? [],
        notes: rawNotes ? String(rawNotes).trim() || null : null,
        disclaimer: SAFETY_DISCLAIMER,
      };
    })
  );

  return NextResponse.json(items);
}

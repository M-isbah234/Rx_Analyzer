import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createClient,
  createStorageClient,
  isServerSupabaseConfigured,
} from "@/lib/supabase/server";
import { SAFETY_DISCLAIMER } from "@/lib/types";

const BUCKET = "prescriptions";
const SIGNED_URL_TTL = 3600;
const UuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { detail: "Supabase is not configured yet." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { detail: "Invalid prescription ID." },
      { status: 400 }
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

  const { data: row, error: rxError } = await supabase
    .from("prescriptions")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (rxError) {
    return NextResponse.json(
      { detail: `Failed to load prescription: ${rxError.message}` },
      { status: 500 }
    );
  }

  if (!row) {
    return NextResponse.json(
      { detail: "Prescription not found." },
      { status: 404 }
    );
  }

  const { data: meds } = await supabase
    .from("medicines")
    .select("*")
    .eq("prescription_id", id)
    .eq("user_id", user.id);

  let signedUrl: string | null = null;
  if (row.image_path) {
    const storageClient = await createStorageClient();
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

  return NextResponse.json({
    id: row.id,
    user_id: row.user_id,
    image_path: row.image_path,
    signed_url: signedUrl,
    created_at: row.created_at,
    medicine_count: row.medicine_count ?? (meds?.length ?? 0),
    has_flagged_items: Boolean(row.has_flagged_items),
    medicines: meds ?? [],
    notes: rawNotes ? String(rawNotes).trim() || null : null,
    disclaimer: SAFETY_DISCLAIMER,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { detail: "Supabase is not configured yet." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { detail: "Invalid prescription ID." },
      { status: 400 }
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

  const { data: existing, error: fetchError } = await supabase
    .from("prescriptions")
    .select("id, image_path")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json(
      { detail: `Failed to locate prescription: ${fetchError.message}` },
      { status: 500 }
    );
  }

  if (!existing) {
    return NextResponse.json(
      { detail: "Prescription not found." },
      { status: 404 }
    );
  }

  const { error: deleteError } = await supabase
    .from("prescriptions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (deleteError) {
    return NextResponse.json(
      { detail: `Failed to delete prescription: ${deleteError.message}` },
      { status: 500 }
    );
  }

  let imageDeleted = false;
  if (existing.image_path) {
    const storageClient = await createStorageClient();
    const { error: storageError } = await storageClient.storage
      .from(BUCKET)
      .remove([existing.image_path]);
    imageDeleted = !storageError;
  }

  return NextResponse.json({
    deleted: true,
    id,
    image_deleted: imageDeleted,
  });
}

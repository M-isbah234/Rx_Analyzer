import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";

const UuidSchema = z.string().uuid();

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
      { detail: "Invalid allergy ID." },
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

  const { data: existing } = await supabase
    .from("user_allergies")
    .select("id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json(
      { detail: "Allergy record not found." },
      { status: 404 }
    );
  }

  const { error } = await supabase
    .from("user_allergies")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json(
      { detail: `Failed to delete allergy: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ deleted: true });
}

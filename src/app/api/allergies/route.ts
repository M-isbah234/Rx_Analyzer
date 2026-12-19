import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";

const CreateAllergySchema = z.object({
  allergen: z
    .string()
    .trim()
    .min(1, "Allergen is required.")
    .max(120, "Allergen is too long.")
    .regex(
      /^[a-zA-Z0-9\s.,()/-]+$/,
      "Allergen contains unsupported characters."
    ),
});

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

  const { data, error } = await supabase
    .from("user_allergies")
    .select("*")
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json(
      { detail: `Failed to load allergies: ${error.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json(data ?? []);
}

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = CreateAllergySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { detail: "Expected { allergen: string }." },
      { status: 422 }
    );
  }

  const { data, error } = await supabase
    .from("user_allergies")
    .upsert(
      { user_id: user.id, allergen: parsed.data.allergen },
      { onConflict: "user_id,allergen" }
    )
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { detail: `Failed to save allergy: ${error?.message ?? "Unknown error"}` },
      { status: 500 }
    );
  }

  return NextResponse.json(data, { status: 201 });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { checkSafety } from "@/lib/safety";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
import { SAFETY_DISCLAIMER } from "@/lib/types";

const SafetyCheckSchema = z.object({
  medicines: z.array(z.string().trim().max(150)).max(50).default([]),
  allergies: z.array(z.string().trim().max(120)).max(50).optional(),
});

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

  const parsed = SafetyCheckSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { detail: "Expected { medicines: string[], allergies?: string[] }." },
      { status: 422 }
    );
  }

  const { data: rows, error: allergyError } = await supabase
    .from("user_allergies")
    .select("allergen")
    .eq("user_id", user.id);

  if (allergyError) {
    return NextResponse.json(
      { detail: `Failed to load saved allergies: ${allergyError.message}` },
      { status: 500 }
    );
  }

  const savedAllergies = (rows ?? [])
    .map((r) => String(r.allergen).trim())
    .filter(Boolean);
  const extraAllergies = (parsed.data.allergies ?? [])
    .map((a) => a.trim())
    .filter(Boolean);

  const combinedAllergies = Array.from(
    new Set([...savedAllergies, ...extraAllergies])
  );

  const warnings = checkSafety(parsed.data.medicines, combinedAllergies);

  return NextResponse.json({
    warnings,
    checked_allergies: combinedAllergies,
    checked_medicines: parsed.data.medicines,
    disclaimer: SAFETY_DISCLAIMER,
  });
}

import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/gemini";
import { isServerSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  return NextResponse.json({
    gemini_configured: isGeminiConfigured(),
    supabase_configured: isServerSupabaseConfigured(),
  });
}

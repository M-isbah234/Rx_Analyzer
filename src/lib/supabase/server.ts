import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export function isServerSupabaseConfigured(): boolean {
  if (!supabaseUrl || !supabaseAnonKey) return false;
  if (
    supabaseUrl.includes("your-project-ref") ||
    supabaseUrl.includes("placeholder") ||
    supabaseAnonKey.includes("your_supabase_anon_key") ||
    supabaseAnonKey.includes("placeholder")
  ) {
    return false;
  }
  return true;
}

export function isServiceRoleConfigured(): boolean {
  return (
    Boolean(serviceRoleKey) &&
    !serviceRoleKey.includes("your_supabase_service_role_key") &&
    !serviceRoleKey.includes("placeholder")
  );
}

/**
 * Cookie-backed Supabase client using @supabase/ssr.
 * Enforces RLS (auth.uid() = user_id) automatically on every query.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    supabaseUrl || "https://placeholder.supabase.co",
    supabaseAnonKey || "placeholder-anon-key",
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component where setting cookies is a no-op.
          }
        },
      },
    }
  );
}

/**
 * Optional service-role client used server-side for signed URLs/storage if configured.
 * Falls back to the authenticated user's SSR client when omitted.
 */
export async function createStorageClient() {
  if (isServerSupabaseConfigured() && isServiceRoleConfigured()) {
    return createSupabaseJsClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return createClient();
}

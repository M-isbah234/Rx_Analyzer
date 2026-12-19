import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createClient,
  createStorageClient,
  isServerSupabaseConfigured,
  isServiceRoleConfigured,
} from "@/lib/supabase/server";

const SignupSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(30, "Username must be at most 30 characters.")
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      "Username can only contain letters, numbers, dots, underscores, or hyphens."
    ),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters.")
    .max(128, "Password must be at most 128 characters."),
});

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { detail: "Supabase is not configured yet." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid signup input.";
    return NextResponse.json({ detail: firstIssue }, { status: 422 });
  }

  const { email, username, password } = parsed.data;
  const lowerUsername = username.toLowerCase();

  // Enforce unique username across existing Supabase users
  if (isServiceRoleConfigured()) {
    const admin = await createStorageClient();
    const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (!listErr && listData?.users) {
      const taken = listData.users.some(
        (u) =>
          String(u.user_metadata?.username ?? "").toLowerCase() ===
          lowerUsername
      );
      if (taken) {
        return NextResponse.json(
          { detail: "Username is already taken. Please choose another." },
          { status: 409 }
        );
      }
    }
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedHost = request.headers.get("x-forwarded-host");
  const originHeader = request.headers.get("origin");
  const appOrigin =
    forwardedProto && forwardedHost
      ? `${forwardedProto.split(",")[0].trim()}://${forwardedHost.split(",")[0].trim()}`
      : originHeader || new URL(request.url).origin;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { username },
      emailRedirectTo: `${appOrigin}/auth/callback`,
    },
  });

  if (error) {
    return NextResponse.json({ detail: error.message }, { status: 400 });
  }

  return NextResponse.json(
    {
      ok: true,
      needsEmailConfirmation: !data.session,
    },
    { status: 201 }
  );
}

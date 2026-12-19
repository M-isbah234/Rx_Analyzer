import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createClient,
  createStorageClient,
  isServerSupabaseConfigured,
  isServiceRoleConfigured,
} from "@/lib/supabase/server";

const LoginSchema = z.object({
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
    .min(1, "Password is required.")
    .max(128, "Password is too long."),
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

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid credentials.";
    return NextResponse.json({ detail: firstIssue }, { status: 422 });
  }

  const { username, password } = parsed.data;
  const lowerUsername = username.toLowerCase();

  if (!isServiceRoleConfigured()) {
    return NextResponse.json(
      { detail: "SUPABASE_SERVICE_ROLE_KEY is required for username login." },
      { status: 503 }
    );
  }

  const admin = await createStorageClient();
  const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  if (listErr) {
    return NextResponse.json(
      { detail: "Unable to verify username right now." },
      { status: 500 }
    );
  }

  const matchedUser = listData?.users?.find(
    (u) =>
      String(u.user_metadata?.username ?? "").toLowerCase() === lowerUsername
  );
  const resolvedEmail = matchedUser?.email ?? null;

  if (!resolvedEmail) {
    return NextResponse.json(
      { detail: "Invalid username or password." },
      { status: 401 }
    );
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: resolvedEmail,
    password,
  });

  if (signInError) {
    return NextResponse.json(
      { detail: "Invalid username or password." },
      { status: 401 }
    );
  }

  return NextResponse.json({ ok: true, username });
}

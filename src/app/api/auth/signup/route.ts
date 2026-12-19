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

  if (!isServiceRoleConfigured()) {
    return NextResponse.json(
      { detail: "SUPABASE_SERVICE_ROLE_KEY is required for instant signup." },
      { status: 503 }
    );
  }

  const admin = await createStorageClient();

  // Check duplicate username or email before creating
  const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (!listErr && listData?.users) {
    const usernameTaken = listData.users.some(
      (u) =>
        String(u.user_metadata?.username ?? "").toLowerCase() === lowerUsername
    );
    if (usernameTaken) {
      return NextResponse.json(
        {
          code: "USERNAME_TAKEN",
          detail: "This username already exists. Please choose a different username.",
        },
        { status: 409 }
      );
    }
    const emailTaken = listData.users.some(
      (u) => (u.email ?? "").toLowerCase() === email.toLowerCase()
    );
    if (emailTaken) {
      return NextResponse.json(
        { detail: "An account with this email already exists." },
        { status: 409 }
      );
    }
  }

  // Create user pre-confirmed (email_confirm: true) so no confirmation email is sent
  const { error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username },
  });

  if (createError) {
    return NextResponse.json({ detail: createError.message }, { status: 400 });
  }

  // Immediately sign the user in so session cookies are set on the response
  const supabase = await createClient();
  const { data: signInData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    });

  if (signInError) {
    return NextResponse.json(
      { ok: true, needsEmailConfirmation: false },
      { status: 201 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      needsEmailConfirmation: !signInData.session,
    },
    { status: 201 }
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Pill,
  User,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { SafetyBanner } from "@/components/SafetyBanner";

export default function SignupPage() {
  const router = useRouter();
  const usernameInputRef = useRef<HTMLInputElement | null>(null);

  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [usernameTakenPopup, setUsernameTakenPopup] = useState<string | null>(
    null
  );

  function handleEditUsername() {
    setUsernameTakenPopup(null);
    setTimeout(() => {
      usernameInputRef.current?.focus();
      usernameInputRef.current?.select();
    }, 30);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setUsernameTakenPopup(null);

    if (username.trim().length < 3) {
      setError("Username must be at least 3 characters.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!isSupabaseConfigured()) {
      setError(
        "Supabase environment variables are not configured. Check your root .env."
      );
      return;
    }

    setLoading(true);
    try {
      const trimmedUsername = username.trim();
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          username: trimmedUsername,
          password,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 409 && body?.code === "USERNAME_TAKEN") {
          setUsernameTakenPopup(trimmedUsername);
          return;
        }
        setError(body?.detail || "Sign up failed.");
        return;
      }

      if (body.needsEmailConfirmation) {
        setMessage(
          "Account created! Please check your email to confirm your address, then log in with your username."
        );
      } else {
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 py-8">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
          <Pill className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Create your Rx Analyzer account
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Your prescriptions stay private and encrypted inside your personal
          folder.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="glass-card space-y-4 rounded-2xl p-6"
      >
        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-300 bg-white/80 py-2.5 pl-10 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="username"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Username
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={usernameInputRef}
              id="username"
              type="text"
              required
              minLength={3}
              maxLength={30}
              pattern="[a-zA-Z0-9._-]+"
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (usernameTakenPopup) setUsernameTakenPopup(null);
              }}
              placeholder="e.g. aamir_99"
              className="w-full rounded-xl border border-slate-300 bg-white/80 py-2.5 pl-10 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="password"
              type="password"
              required
              minLength={6}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border border-slate-300 bg-white/80 py-2.5 pl-10 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="confirm-password"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Confirm password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="confirm-password"
              type="password"
              required
              minLength={6}
              maxLength={128}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full rounded-xl border border-slate-300 bg-white/80 py-2.5 pl-10 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        {error && (
          <div className="glass-tint-rose rounded-xl px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {message && (
          <div className="glass-tint-emerald flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{message}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{loading ? "Creating account..." : "Create account"}</span>
        </button>

        <p className="text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-teal-700 hover:underline"
          >
            Log in
          </Link>
        </p>
      </form>

      <SafetyBanner compact />

      {!isSupabaseConfigured() && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
          <p className="font-semibold">Setup required before signing up</p>
          <p className="mt-1">
            Replace the placeholder values in{" "}
            <code className="rounded bg-sky-100 px-1 py-0.5 font-mono">
              .env
            </code>{" "}
            with your real Supabase URL and Anon Key, then restart Next.js.
          </p>
        </div>
      )}

      {/* Popup modal when username already exists */}
      {usernameTakenPopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="username-taken-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          onClick={handleEditUsername}
        >
          <div
            className="glass-card w-full max-w-sm rounded-2xl bg-white/90 p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2
              id="username-taken-title"
              className="mt-4 text-lg font-bold text-slate-900"
            >
              Username already exists
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              The username{" "}
              <span className="font-semibold text-slate-900">
                @{usernameTakenPopup}
              </span>{" "}
              is already taken. Please edit your username and try again.
            </p>
            <button
              type="button"
              onClick={handleEditUsername}
              className="mt-5 w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800"
            >
              Edit username
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

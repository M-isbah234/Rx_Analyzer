"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { History, LogOut, Pill, ScanLine } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  async function handleSignOut() {
    if (!isSupabaseConfigured()) return;
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      active
        ? "bg-teal-50 text-teal-800"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
            <Pill className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-slate-900">
              Rx Reader
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              EN / اردو Prescription Aid
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <Link href="/" className={navLinkClass(pathname === "/")}>
            <ScanLine className="h-4 w-4" />
            <span>Scan</span>
          </Link>
          <Link
            href="/history"
            className={navLinkClass(pathname?.startsWith("/history") ?? false)}
          >
            <History className="h-4 w-4" />
            <span>My History</span>
          </Link>

          {user ? (
            <div className="ml-1 flex items-center gap-2">
              {user.email && (
                <span
                  className="hidden max-w-[160px] truncate rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 md:inline-block"
                  title={user.email}
                >
                  {user.email}
                </span>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                title={user.email ?? "Sign out"}
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="ml-1 inline-flex items-center rounded-lg bg-teal-700 px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              Log in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

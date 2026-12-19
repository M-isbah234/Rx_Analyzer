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
    `inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
      active
        ? "bg-teal-600/12 text-teal-800 ring-1 ring-teal-600/20"
        : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
    }`;

  return (
    <header className="glass-nav sticky top-0 z-30">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3.5 sm:h-16 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm sm:h-9 sm:w-9">
            <Pill className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              Rx Analyzer
            </span>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              EN / اردو Prescription Aid
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <Link href="/" className={navLinkClass(pathname === "/")}>
            <ScanLine className="h-4 w-4 shrink-0" />
            <span>Scan</span>
          </Link>
          <Link
            href="/history"
            className={navLinkClass(pathname?.startsWith("/history") ?? false)}
          >
            <History className="h-4 w-4 shrink-0" />
            <span>History</span>
          </Link>

          {user ? (
            <div className="ml-0.5 flex items-center gap-2 sm:ml-1">
              {(user.user_metadata?.username || user.email) && (
                <span
                  className="hidden max-w-[160px] truncate rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 md:inline-block"
                  title={String(user.user_metadata?.username ?? user.email)}
                >
                  {user.user_metadata?.username
                    ? `@${user.user_metadata.username}`
                    : user.email}
                </span>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200/80 bg-white/60 px-2.5 py-1.5 text-xs font-medium text-slate-700 backdrop-blur-md transition-colors hover:bg-white/90 sm:px-3 sm:text-sm"
                title={user.email ?? "Sign out"}
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="ml-0.5 inline-flex items-center whitespace-nowrap rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 sm:ml-1 sm:px-3.5 sm:text-sm"
            >
              Log in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

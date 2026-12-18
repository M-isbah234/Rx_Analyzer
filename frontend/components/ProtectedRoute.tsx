"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "authenticated">(
    "checking"
  );

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      router.replace("/login");
      return;
    }

    const supabase = getSupabaseClient();
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/login");
      } else {
        setStatus("authenticated");
      }
    });
  }, [router]);

  if (status === "checking") {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
          Checking session...
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

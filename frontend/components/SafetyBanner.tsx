import { ShieldAlert } from "lucide-react";
import { SAFETY_DISCLAIMER } from "@/lib/types";

interface SafetyBannerProps {
  compact?: boolean;
}

export function SafetyBanner({ compact = false }: SafetyBannerProps) {
  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 ${
        compact ? "px-3.5 py-2.5 text-xs" : "px-4 py-3 text-sm"
      }`}
    >
      <ShieldAlert
        className={`shrink-0 text-amber-600 ${compact ? "mt-0.5 h-4 w-4" : "mt-0.5 h-5 w-5"}`}
      />
      <p className="leading-relaxed">
        <span className="font-semibold">Safety reminder:</span>{" "}
        {SAFETY_DISCLAIMER}
      </p>
    </div>
  );
}

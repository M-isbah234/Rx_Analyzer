import { AlertCircle, Calendar, Clock, Pill } from "lucide-react";
import type { MedicineItem } from "@/lib/types";
import { ConfidenceBadge } from "./ConfidenceBadge";

interface MedicineCardProps {
  medicine: MedicineItem;
  language?: "en" | "ur" | "both";
}

export function MedicineCard({
  medicine,
  language = "both",
}: MedicineCardProps) {
  const isFlagged = medicine.confidence === "please_confirm";

  return (
    <article
      className={`glass-card rounded-2xl p-4 transition-all hover:bg-white/80 hover:shadow-[0_12px_36px_rgba(15,23,42,0.08)] sm:p-5 ${
        isFlagged ? "!border-amber-300/90" : ""
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-start gap-2 break-words text-base font-bold text-slate-900 sm:text-lg">
            <Pill className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
            <span className="min-w-0 break-words">{medicine.drug}</span>
          </h3>
          {medicine.dose && (
            <p className="mt-0.5 text-sm font-medium text-slate-600">
              Dose: {medicine.dose}
            </p>
          )}
        </div>
        <div className="shrink-0">
          <ConfidenceBadge confidence={medicine.confidence} />
        </div>
      </div>

      {/* Quick tags */}
      <div className="mt-3 flex flex-wrap gap-2">
        {medicine.frequency && (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            <Clock className="h-3 w-3 text-slate-500" />
            {medicine.frequency}
          </span>
        )}
        {medicine.duration && (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            <Calendar className="h-3 w-3 text-slate-500" />
            {medicine.duration}
          </span>
        )}
        {medicine.is_prn && (
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
            PRN — Only if needed
          </span>
        )}
        {medicine.instructions && (
          <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
            {medicine.instructions}
          </span>
        )}
      </div>

      {/* Pharmacist warning */}
      {isFlagged && (
        <div className="glass-tint-amber mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            {medicine.warning ||
              "Handwriting unclear — please confirm with your pharmacist before taking."}
          </span>
        </div>
      )}

      {/* Plain language explanations */}
      <div className="mt-4 space-y-2.5 border-t border-slate-200/60 pt-3.5">
        {(language === "en" || language === "both") &&
          medicine.plain_english && (
            <p className="text-sm leading-relaxed text-slate-700">
              <span className="mr-1.5 text-xs font-bold uppercase tracking-wide text-teal-700">
                EN
              </span>
              {medicine.plain_english}
            </p>
          )}

        {(language === "ur" || language === "both") && medicine.plain_urdu && (
          <p
            dir="rtl"
            lang="ur"
            className="font-urdu text-base text-slate-800"
          >
            {medicine.plain_urdu}
          </p>
        )}
      </div>

      {/* Suggested times */}
      {!medicine.is_prn && medicine.suggested_times.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span className="text-xs font-medium text-slate-500">
            Suggested times:
          </span>
          {medicine.suggested_times.map((time) => (
            <span
              key={time}
              className="rounded-md border border-teal-200 bg-teal-50/70 px-2 py-0.5 text-xs font-semibold text-teal-800"
            >
              {time}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

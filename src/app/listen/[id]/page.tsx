"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Volume2 } from "lucide-react";
import { fetchPrescriptionById } from "@/lib/api";
import type { PrescriptionHistoryItem } from "@/lib/types";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { SafetyBanner } from "@/components/SafetyBanner";
import { ConfidenceBadge } from "@/components/ConfidenceBadge";
import { AudioPlayer } from "@/components/AudioPlayer";

function ListenContent() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [prescription, setPrescription] =
    useState<PrescriptionHistoryItem | null>(null);
  const [language, setLanguage] = useState<"en" | "ur">("en");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetchPrescriptionById(id)
      .then(setPrescription)
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Failed to load prescription."
        )
      )
      .finally(() => setLoading(false));
  }, [id]);

  const fullText = useMemo(() => {
    if (!prescription) return "";
    return prescription.medicines
      .map((m, idx) =>
        language === "ur"
          ? `${idx + 1}. ${m.plain_urdu || m.drug}`
          : `${idx + 1}. ${m.drug}. ${m.plain_english}`
      )
      .join(" ");
  }, [prescription, language]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
      </div>
    );
  }

  if (error || !prescription) {
    return (
      <div className="mx-auto max-w-xl py-10 text-center">
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || "Prescription not found."}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SafetyBanner />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href={`/results/${prescription.id}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to results
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl">
            <Volume2 className="h-6 w-6 shrink-0 text-teal-700" />
            Listen &amp; Translate
          </h1>
        </div>

        {/* English / Urdu toggle */}
        <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-white p-1 shadow-sm sm:inline-flex">
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              language === "en"
                ? "bg-teal-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage("ur")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
              language === "ur"
                ? "bg-teal-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            اردو
          </button>
        </div>
      </div>

      {/* Play all card */}
      <section className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-800">
          {language === "ur"
            ? "پورا نسخہ سنیں (Read All in Urdu)"
            : "Read All Medicines in English"}
        </h2>
        <div className="mt-3">
          <AudioPlayer
            text={fullText}
            language={language}
            label={
              language === "ur"
                ? "تمام ادویات اردو میں سنیں"
                : "Play all in English"
            }
          />
        </div>
      </section>

      {/* Per-medicine cards */}
      <div className="space-y-4">
        {prescription.medicines.map((med, idx) => {
          const itemText =
            language === "ur"
              ? med.plain_urdu || med.drug
              : `${med.drug}. ${med.plain_english}`;

          return (
            <article
              key={med.id ?? `${med.drug}-${idx}`}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {idx + 1}. {med.drug}
                  </h3>
                  {med.dose && (
                    <p className="text-xs font-medium text-slate-500">
                      {med.dose} • {med.frequency}
                    </p>
                  )}
                </div>
                <ConfidenceBadge confidence={med.confidence} />
              </div>

              <div className="mt-3 space-y-2">
                {language === "en" ? (
                  <p className="text-base leading-relaxed text-slate-800">
                    {med.plain_english}
                  </p>
                ) : (
                  <p
                    dir="rtl"
                    lang="ur"
                    className="font-urdu text-xl text-slate-900"
                  >
                    {med.plain_urdu}
                  </p>
                )}
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <AudioPlayer
                  text={itemText}
                  language={language}
                  label={language === "ur" ? "سنیں" : "Play this medicine"}
                />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export default function ListenPage() {
  return (
    <ProtectedRoute>
      <ListenContent />
    </ProtectedRoute>
  );
}

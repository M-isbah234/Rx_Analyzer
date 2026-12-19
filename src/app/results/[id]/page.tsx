"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Loader2,
  Maximize2,
  ShieldAlert,
  Volume2,
  X,
} from "lucide-react";
import { checkSafety, fetchPrescriptionById } from "@/lib/api";
import type { PrescriptionHistoryItem, SafetyWarning } from "@/lib/types";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { SafetyBanner } from "@/components/SafetyBanner";
import { MedicineCard } from "@/components/MedicineCard";
import { AudioPlayer } from "@/components/AudioPlayer";

function ResultContent() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [prescription, setPrescription] =
    useState<PrescriptionHistoryItem | null>(null);
  const [warnings, setWarnings] = useState<SafetyWarning[]>([]);
  const [safetyChecked, setSafetyChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [listenOpen, setListenOpen] = useState(false);
  const [listenLang, setListenLang] = useState<"en" | "ur">("en");
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);

    fetchPrescriptionById(id)
      .then(async (rx) => {
        if (!active) return;
        setPrescription(rx);
        if (rx.medicines.length > 0) {
          try {
            const safety = await checkSafety(rx.medicines.map((m) => m.drug));
            if (active) {
              setWarnings(safety.warnings);
              setSafetyChecked(true);
            }
          } catch {
            // Non-blocking
          }
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load prescription."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const combinedSpeechText = useMemo(() => {
    if (!prescription) return "";
    return prescription.medicines
      .map((m, i) => {
        if (listenLang === "ur") {
          return `${i + 1}. ${m.plain_urdu || m.drug}`;
        }
        return `${i + 1}. ${m.drug}. ${m.plain_english}`;
      })
      .join(" ");
  }, [prescription, listenLang]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
          Loading extracted prescription...
        </div>
      </div>
    );
  }

  if (error || !prescription) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-10 text-center">
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || "Prescription not found."}
        </p>
        <Link
          href="/history"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My History
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SafetyBanner />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/history"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            My History
          </Link>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Prescription Results
          </h1>
          <p className="text-xs text-slate-500">
            Uploaded {new Date(prescription.created_at).toLocaleString()} •{" "}
            {prescription.medicine_count}{" "}
            {prescription.medicine_count === 1 ? "medicine" : "medicines"}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={() => setListenOpen((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-800 transition-colors hover:bg-teal-100 sm:py-2"
          >
            <Volume2 className="h-4 w-4" />
            Listen (EN / اردو)
          </button>
          <Link
            href={`/listen/${prescription.id}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 sm:py-2"
          >
            Full Listen View
          </Link>
          <Link
            href={`/reminders/${prescription.id}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 sm:py-2"
          >
            <BellRing className="h-4 w-4" />
            Set Dose Reminders
          </Link>
        </div>
      </div>

      {/* Inline Listen / Translation Panel */}
      {listenOpen && (
        <section className="rounded-2xl border border-teal-200 bg-teal-50/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">
              Read-Aloud Audio &amp; Translation Panel
            </h2>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setListenLang("en")}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  listenLang === "en"
                    ? "bg-teal-700 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setListenLang("ur")}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  listenLang === "ur"
                    ? "bg-teal-700 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                اردو
              </button>
            </div>
          </div>

          <AudioPlayer text={combinedSpeechText} language={listenLang} />

          <div className="space-y-2 rounded-xl border border-teal-100 bg-white p-4">
            {prescription.medicines.map((m, idx) =>
              listenLang === "ur" ? (
                <p
                  key={m.id ?? idx}
                  dir="rtl"
                  lang="ur"
                  className="font-urdu text-base text-slate-800"
                >
                  {idx + 1}. {m.plain_urdu || m.drug}
                </p>
              ) : (
                <p key={m.id ?? idx} className="text-sm text-slate-700">
                  <span className="font-semibold">{idx + 1}. {m.drug}:</span>{" "}
                  {m.plain_english}
                </p>
              )
            )}
          </div>
        </section>
      )}

      {/* Allergy & interaction alerts */}
      {warnings.length > 0 ? (
        <section className="space-y-2.5">
          {warnings.map((w, idx) => (
            <div
              key={`${w.type}-${idx}`}
              className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold">
                  {w.type === "allergy"
                    ? "Allergy Alert"
                    : "Possible Drug Interaction"}{" "}
                  <span className="ml-1 rounded-full bg-rose-200/70 px-2 py-0.5 text-[11px] uppercase">
                    {w.severity}
                  </span>
                </p>
                <p className="mt-0.5">{w.message}</p>
              </div>
            </div>
          ))}
        </section>
      ) : (
        safetyChecked && (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              No allergy or known interaction warnings found in our local rules.
              Always confirm with your pharmacist.
            </span>
          </div>
        )
      )}

      {/* Flagged handwriting warning */}
      {prescription.has_flagged_items && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <p>
            One or more medicines were flagged as{" "}
            <span className="font-semibold">Please confirm</span> because
            handwriting was unclear. Verify those items with your pharmacist
            before taking.
          </p>
        </div>
      )}

      {/* General notes from Gemini */}
      {prescription.notes && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
          <span className="font-semibold text-slate-900">Doctor / Reader notes:</span>{" "}
          {prescription.notes}
        </div>
      )}

      {/* Main split grid: Image preview + medicine cards */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-20">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="text-sm font-semibold text-slate-800">
                Uploaded Prescription
              </span>
              {prescription.signed_url && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Zoom
                </button>
              )}
            </div>
            {prescription.signed_url ? (
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="block w-full cursor-zoom-in bg-slate-50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={prescription.signed_url}
                  alt="Uploaded prescription"
                  className="w-full max-h-[540px] object-contain"
                />
              </button>
            ) : (
              <div className="flex h-64 items-center justify-center bg-slate-50 text-sm text-slate-400">
                Image preview unavailable
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-7">
          {prescription.medicines.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              No readable medicines were extracted from this image. Try
              uploading a clearer, well-lit photo.
            </div>
          ) : (
            prescription.medicines.map((med, index) => (
              <MedicineCard
                key={med.id ?? `${med.drug}-${index}`}
                medicine={med}
              />
            ))
          )}
        </div>
      </div>

      {/* Fullscreen zoom lightbox */}
      {zoomOpen && prescription.signed_url && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom preview"
            className="absolute right-4 top-4 rounded-full bg-white/90 p-2 text-slate-900 shadow hover:bg-white"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={prescription.signed_url}
            alt="Zoomed prescription"
            className="max-h-[92vh] max-w-[92vw] rounded-xl bg-white object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

export default function ResultPage() {
  return (
    <ProtectedRoute>
      <ResultContent />
    </ProtectedRoute>
  );
}

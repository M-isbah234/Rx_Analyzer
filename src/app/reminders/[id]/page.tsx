"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  Loader2,
} from "lucide-react";
import { fetchPrescriptionById } from "@/lib/api";
import type { MedicineItem, PrescriptionHistoryItem } from "@/lib/types";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { SafetyBanner } from "@/components/SafetyBanner";
import { ConfidenceBadge } from "@/components/ConfidenceBadge";

function parseDurationDays(duration: string): number {
  const match = duration.match(/(\d+)/);
  if (!match) return 7;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 7;
  return parsed;
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function RemindersContent() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [prescription, setPrescription] =
    useState<PrescriptionHistoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<string>(todayKey());
  const [takenKeys, setTakenKeys] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const storageKey = id ? `rx-reminders:${id}:${todayKey()}` : "";

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetchPrescriptionById(id)
      .then((rx) => {
        setPrescription(rx);
        setStartDate(rx.created_at.slice(0, 10));
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Failed to load reminders."
        )
      )
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) setTakenKeys(JSON.parse(saved));
    } catch {
      // Ignore storage errors
    }
  }, [storageKey]);

  const { timedSlots, prnMedicines, maxDays, dayNumber } = useMemo(() => {
    const slots = new Map<string, MedicineItem[]>();
    const prn: MedicineItem[] = [];
    let longestCourse = 7;

    if (!prescription) {
      return {
        timedSlots: [] as [string, MedicineItem[]][],
        prnMedicines: prn,
        maxDays: longestCourse,
        dayNumber: 1,
      };
    }

    for (const med of prescription.medicines) {
      if (med.is_prn) {
        prn.push(med);
        continue;
      }
      if (med.duration) {
        longestCourse = Math.max(longestCourse, parseDurationDays(med.duration));
      }
      const times =
        med.suggested_times.length > 0 ? med.suggested_times : ["08:00"];
      for (const t of times) {
        const current = slots.get(t) ?? [];
        current.push(med);
        slots.set(t, current);
      }
    }

    const startMs = new Date(`${startDate}T00:00:00`).getTime();
    const nowMs = new Date(`${todayKey()}T00:00:00`).getTime();
    const diffDays = Number.isFinite(startMs)
      ? Math.floor((nowMs - startMs) / 86_400_000) + 1
      : 1;
    const clampedDay = Math.min(Math.max(diffDays, 1), longestCourse);

    const sortedSlots = Array.from(slots.entries()).sort(([a], [b]) =>
      a.localeCompare(b)
    );

    return {
      timedSlots: sortedSlots,
      prnMedicines: prn,
      maxDays: longestCourse,
      dayNumber: clampedDay,
    };
  }, [prescription, startDate]);

  function toggleTaken(key: string) {
    setTakenKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (storageKey) {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
      }
      return next;
    });
  }

  async function handleCopySchedule() {
    const lines = [
      `Rx Analyzer Daily Schedule (Day ${dayNumber} of ${maxDays})`,
      ...timedSlots.flatMap(([time, meds]) => [
        `\n${time}`,
        ...meds.map((m) => `  - ${m.drug}${m.dose ? ` (${m.dose})` : ""}${m.instructions ? ` — ${m.instructions}` : ""}`),
      ]),
    ];
    if (prnMedicines.length > 0) {
      lines.push("\nOnly if needed (PRN):");
      for (const m of prnMedicines) {
        lines.push(`  - ${m.drug}${m.dose ? ` (${m.dose})` : ""}`);
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unsupported
    }
  }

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

  const progressPct = Math.round((dayNumber / maxDays) * 100);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SafetyBanner />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/results/${prescription.id}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to results
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-slate-900">
            <BellRing className="h-6 w-6 text-teal-700" />
            Dose Reminders &amp; Schedule
          </h1>
        </div>

        <button
          type="button"
          onClick={handleCopySchedule}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          {copied ? (
            <Check className="h-4 w-4 text-emerald-600" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          {copied ? "Copied!" : "Copy schedule"}
        </button>
      </div>

      {/* Top warning banner for flagged items */}
      {prescription.has_flagged_items && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <p>
            <span className="font-semibold">Confirm before scheduling:</span>{" "}
            Some medicines on this prescription are marked{" "}
            <span className="font-semibold">Please confirm</span>. Double-check
            times and doses with your pharmacist before following this schedule.
          </p>
        </div>
      )}

      {/* Course progress bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <span className="flex items-center gap-1.5 font-semibold text-slate-900">
            <CalendarDays className="h-4 w-4 text-teal-700" />
            Course Progress
          </span>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              Start:
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700"
              />
            </label>
            <span className="font-bold text-teal-700">
              Day {dayNumber} of {maxDays}
            </span>
          </div>
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-teal-600 transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Today&apos;s checked-off doses are saved locally in your browser.
        </p>
      </section>

      {/* Auto-generated timed schedule */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Daily Timed Schedule
        </h2>

        {timedSlots.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No scheduled daily doses found for this prescription.
          </div>
        ) : (
          timedSlots.map(([time, meds]) => (
            <div
              key={time}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                <Clock className="h-4 w-4 text-teal-700" />
                <span className="text-base font-bold text-slate-900">
                  {time}
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {meds.map((med, idx) => {
                  const key = `${time}-${med.id ?? med.drug}-${idx}`;
                  const done = Boolean(takenKeys[key]);

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleTaken(key)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                        done
                          ? "border-emerald-200 bg-emerald-50/70"
                          : "border-slate-200 bg-slate-50/50 hover:bg-slate-100/70"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <CheckCircle2
                          className={`mt-0.5 h-5 w-5 shrink-0 ${
                            done ? "text-emerald-600" : "text-slate-300"
                          }`}
                        />
                        <div className="min-w-0">
                          <p
                            className={`break-words text-sm font-semibold ${
                              done
                                ? "text-emerald-900 line-through"
                                : "text-slate-900"
                            }`}
                          >
                            {med.drug}{" "}
                            {med.dose && (
                              <span className="font-normal text-slate-600">
                                — {med.dose}
                              </span>
                            )}
                          </p>
                          {(med.instructions || med.frequency) && (
                            <p className="text-xs text-slate-500">
                              {[med.frequency, med.instructions]
                                .filter(Boolean)
                                .join(" • ")}
                            </p>
                          )}
                        </div>
                      </div>
                      <ConfidenceBadge confidence={med.confidence} />
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </section>

      {/* Separate PRN section */}
      {prnMedicines.length > 0 && (
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-indigo-950">
            <Info className="h-5 w-5 text-indigo-600" />
            Only If Needed (PRN / SOS)
          </h2>
          <p className="mt-1 text-xs text-indigo-800">
            These medicines do NOT have a fixed daily reminder. Take only when
            needed according to your doctor&apos;s instructions.
          </p>

          <div className="mt-3 space-y-2.5">
            {prnMedicines.map((med, idx) => (
              <div
                key={med.id ?? `prn-${idx}`}
                className="rounded-xl border border-indigo-200 bg-white p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    {med.drug}{" "}
                    {med.dose && (
                      <span className="font-normal text-slate-600">
                        — {med.dose}
                      </span>
                    )}
                  </p>
                  <ConfidenceBadge confidence={med.confidence} />
                </div>
                {med.plain_english && (
                  <p className="mt-1 text-xs text-slate-600">
                    {med.plain_english}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function RemindersPage() {
  return (
    <ProtectedRoute>
      <RemindersContent />
    </ProtectedRoute>
  );
}

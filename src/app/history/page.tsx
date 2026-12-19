"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  FileImage,
  Loader2,
  Plus,
  Search,
  Trash2,
  Volume2,
} from "lucide-react";
import { deletePrescription, fetchPrescriptions } from "@/lib/api";
import type { PrescriptionHistoryItem } from "@/lib/types";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { SafetyBanner } from "@/components/SafetyBanner";

type FilterMode = "all" | "flagged" | "clear";

function HistoryContent() {
  const [items, setItems] = useState<PrescriptionHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    setLoading(true);
    fetchPrescriptions()
      .then(setItems)
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load prescription history."
        )
      )
      .finally(() => setLoading(false));
  }, []);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "flagged" && !item.has_flagged_items) return false;
      if (filter === "clear" && item.has_flagged_items) return false;
      if (!q) return true;
      return item.medicines.some(
        (m) =>
          m.drug.toLowerCase().includes(q) ||
          m.plain_english.toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Delete this prescription and its stored image permanently?"
    );
    if (!confirmed) return;

    setDeletingId(id);
    try {
      await deletePrescription(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete prescription."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <SafetyBanner compact />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            My Prescription History
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Private to your account. Images are served via short-lived signed
            URLs.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 sm:w-auto sm:py-2"
        >
          <Plus className="h-4 w-4" />
          Scan new prescription
        </Link>
      </div>

      {/* Filter & search bar */}
      {items.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid w-full grid-cols-3 rounded-xl border border-slate-200 bg-white p-1 shadow-sm sm:inline-flex sm:w-auto">
            {(["all", "flagged", "clear"] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  filter === mode
                    ? "bg-teal-700 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search medicine..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="flex items-center gap-2.5 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
            Loading your history...
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <FileImage className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            No prescriptions saved yet
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Upload your first prescription to see it here with English and Urdu
            instructions.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Scan a prescription
          </Link>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No prescriptions match your current search or filter.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
            >
              <Link
                href={`/results/${item.id}`}
                className="block h-44 overflow-hidden bg-slate-100"
              >
                {item.signed_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.signed_url}
                    alt="Saved prescription"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    Preview unavailable
                  </div>
                )}
              </Link>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">
                    {new Date(item.created_at).toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                  {item.has_flagged_items ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      <AlertTriangle className="h-3 w-3" />
                      Flagged
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      Clear
                    </span>
                  )}
                </div>

                <h2 className="mt-1.5 text-base font-bold text-slate-900">
                  {item.medicine_count}{" "}
                  {item.medicine_count === 1 ? "medicine" : "medicines"}
                </h2>

                {item.medicines.length > 0 && (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {item.medicines.map((m) => m.drug).join(", ")}
                  </p>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/results/${item.id}`}
                      className="text-sm font-semibold text-teal-700 hover:underline"
                    >
                      View
                    </Link>
                    <Link
                      href={`/listen/${item.id}`}
                      title="Listen (EN / اردو)"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700"
                    >
                      <Volume2 className="h-4 w-4" />
                    </Link>
                    <Link
                      href={`/reminders/${item.id}`}
                      title="Dose Reminders"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700"
                    >
                      <BellRing className="h-4 w-4" />
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    disabled={deletingId === item.id}
                    aria-label="Delete prescription"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  >
                    {deletingId === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default function HistoryPage() {
  return (
    <ProtectedRoute>
      <HistoryContent />
    </ProtectedRoute>
  );
}

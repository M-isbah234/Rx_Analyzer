"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  History,
  ImagePlus,
  Loader2,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  addAllergy,
  analyzePrescription,
  deleteAllergy,
  fetchAllergies,
  fetchConfigStatus,
} from "@/lib/api";
import type { AllergyItem, ConfigStatus } from "@/lib/types";
import { compressImageForUpload } from "@/lib/image";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { SafetyBanner } from "@/components/SafetyBanner";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

export default function ScanPage() {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [isSignedIn, setIsSignedIn] = useState(false);
  const [frontendSupabaseReady, setFrontendSupabaseReady] = useState(true);
  const [backendStatus, setBackendStatus] = useState<ConfigStatus | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [allergies, setAllergies] = useState<AllergyItem[]>([]);
  const [newAllergen, setNewAllergen] = useState("");
  const [savingAllergy, setSavingAllergy] = useState(false);

  useEffect(() => {
    const ready = isSupabaseConfigured();
    setFrontendSupabaseReady(ready);

    fetchConfigStatus()
      .then(setBackendStatus)
      .catch(() => setBackendStatus(null));

    if (!ready) return;
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        const signedIn = Boolean(data.user);
        setIsSignedIn(signedIn);
        if (signedIn) {
          fetchAllergies()
            .then(setAllergies)
            .catch(() => setAllergies([]));
        }
      });
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleFileSelected(file: File | undefined) {
    setError(null);
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Please select a JPEG, PNG, or WEBP image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Image exceeds the 10 MB maximum file size.");
      return;
    }

    setSelectedFile(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelected(e.dataTransfer.files?.[0]);
  }

  async function handleAnalyze() {
    if (!selectedFile) return;
    if (!isSignedIn) {
      router.push("/login");
      return;
    }

    setError(null);
    setAnalyzing(true);
    try {
      const uploadFile = await compressImageForUpload(selectedFile);
      const result = await analyzePrescription(uploadFile);
      router.push(`/results/${result.id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not analyze prescription image."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleAddAllergy(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newAllergen.trim();
    if (!cleaned || !isSignedIn) return;
    setSavingAllergy(true);
    try {
      const item = await addAllergy(cleaned);
      setAllergies((prev) =>
        prev.some((a) => a.id === item.id) ? prev : [...prev, item]
      );
      setNewAllergen("");
    } catch {
      // Non-blocking error
    } finally {
      setSavingAllergy(false);
    }
  }

  async function handleRemoveAllergy(id: string) {
    try {
      await deleteAllergy(id);
      setAllergies((prev) => prev.filter((a) => a.id !== id));
    } catch {
      // Non-blocking error
    }
  }

  const missingSetup =
    !frontendSupabaseReady ||
    (backendStatus !== null &&
      (!backendStatus.gemini_configured || !backendStatus.supabase_configured));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SafetyBanner />

      {missingSetup && (
        <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
          <Settings className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <div className="space-y-1">
            <p className="font-semibold">API Keys Needed for Full Scanning</p>
            <ul className="list-disc pl-4 space-y-0.5">
              {!frontendSupabaseReady && (
                <li>
                  Set real Supabase URL &amp; Anon Key in the root{" "}
                  <code className="font-mono">.env</code>
                </li>
              )}
              {backendStatus && !backendStatus.supabase_configured && (
                <li>
                  Set real Supabase URL &amp; Service Role Key in the root{" "}
                  <code className="font-mono">.env</code>
                </li>
              )}
              {backendStatus && !backendStatus.gemini_configured && (
                <li>
                  Set real <code className="font-mono">GEMINI_API_KEY</code> in
                  the root <code className="font-mono">.env</code>
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Scan a Prescription
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Upload a clear photo to get plain{" "}
            <span className="font-semibold">English</span> and{" "}
            <span className="font-semibold font-urdu">اردو</span> instructions,
            audio playback, and safety flags.
          </p>
        </div>

        <Link
          href="/history"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 sm:w-auto sm:py-2"
        >
          <History className="h-4 w-4 text-teal-700" />
          My History
        </Link>
      </div>

      {/* Upload / Capture card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFileSelected(e.target.files?.[0])}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => handleFileSelected(e.target.files?.[0])}
        />

        {previewUrl ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Selected prescription preview"
                className="mx-auto max-h-[420px] w-full object-contain"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 truncate text-sm text-slate-600">
                <span className="font-medium text-slate-900">
                  {selectedFile?.name}
                </span>{" "}
                ({selectedFile ? (selectedFile.size / 1024 / 1024).toFixed(2) : 0}{" "}
                MB)
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={analyzing}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:w-auto sm:py-2"
                >
                  Change photo
                </button>
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={analyzing}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:py-2"
                >
                  {analyzing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {analyzing ? "Reading prescription..." : "Analyze prescription"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
              isDragging
                ? "border-teal-600 bg-teal-50/70"
                : "border-slate-300 bg-slate-50/70"
            }`}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              <Upload className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              Take a photo, drag &amp; drop, or choose from gallery
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              JPEG, PNG, or WEBP up to 10 MB. Stored privately in your account.
            </p>

            <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 sm:w-auto sm:py-2.5"
              >
                <Camera className="h-4 w-4" />
                Capture with camera
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 sm:w-auto sm:py-2.5"
              >
                <ImagePlus className="h-4 w-4" />
                Upload from gallery
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!isSignedIn && (
          <p className="mt-4 text-center text-xs text-slate-500">
            Please{" "}
            <Link
              href="/login"
              className="font-semibold text-teal-700 hover:underline"
            >
              log in
            </Link>{" "}
            or{" "}
            <Link
              href="/signup"
              className="font-semibold text-teal-700 hover:underline"
            >
              create an account
            </Link>{" "}
            to analyze and save prescriptions securely.
          </p>
        )}
      </section>

      {/* Saved allergies panel */}
      {isSignedIn && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              My Saved Allergies
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Automatically checked against every prescription you analyze (e.g.,
            Penicillin, Aspirin, Sulfa).
          </p>

          <form onSubmit={handleAddAllergy} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={newAllergen}
              onChange={(e) => setNewAllergen(e.target.value)}
              placeholder="Add allergen (e.g. Penicillin)"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 sm:py-2"
            />
            <button
              type="submit"
              disabled={savingAllergy || !newAllergen.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 sm:py-2"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </form>

          {allergies.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {allergies.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800"
                >
                  {item.allergen}
                  <button
                    type="button"
                    onClick={() => handleRemoveAllergy(item.id)}
                    aria-label={`Remove ${item.allergen}`}
                    className="rounded-full p-0.5 hover:bg-rose-200/70"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, Volume2 } from "lucide-react";
import { synthesizeSpeech } from "@/lib/api";

interface AudioPlayerProps {
  text: string;
  language: "en" | "ur";
  label?: string;
}

export function AudioPlayer({ text, language, label }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Reset audio URL when text or language changes
    setPlaying(false);
    setError(null);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [text, language]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  async function handleTogglePlay() {
    setError(null);
    if (!text.trim()) {
      setError("No text available to read aloud.");
      return;
    }

    if (audioUrl && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        await audioRef.current.play();
        setPlaying(true);
      }
      return;
    }

    setLoading(true);
    try {
      const blob = await synthesizeSpeech(text, language);
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);

      // Play once the audio element updates
      setTimeout(async () => {
        if (audioRef.current) {
          audioRef.current.src = url;
          await audioRef.current.play();
          setPlaying(true);
        }
      }, 40);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate audio."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <button
          type="button"
          onClick={handleTogglePlay}
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:py-2"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : playing ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          <span>
            {loading
              ? "Generating audio..."
              : playing
              ? "Pause"
              : label ??
                (language === "ur"
                  ? "Listen in اردو"
                  : "Listen in English")}
          </span>
        </button>

        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
          <Volume2 className="h-3.5 w-3.5" />
          {language === "ur" ? "Urdu (MP3)" : "English (MP3)"}
        </span>
      </div>

      <audio
        ref={audioRef}
        src={audioUrl ?? undefined}
        controls={Boolean(audioUrl)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        className={audioUrl ? "mt-2 h-10 w-full" : "hidden"}
      />

      {error && (
        <p className="text-xs font-medium text-rose-600">{error}</p>
      )}
    </div>
  );
}

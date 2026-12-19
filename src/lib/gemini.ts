import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { MedicineItem } from "./types";

const RawMedicineSchema = z.object({
  drug: z.string().optional().default("Unreadable medicine"),
  dose: z.string().optional().default(""),
  frequency: z.string().optional().default(""),
  duration: z.string().optional().default(""),
  instructions: z.string().optional().default(""),
  is_prn: z.boolean().optional().default(false),
  plain_english: z.string().optional().default(""),
  plain_urdu: z.string().optional().default(""),
  confidence: z.string().optional().default("please_confirm"),
  warning: z.string().nullable().optional().default(null),
  suggested_times: z.array(z.string()).optional().default([]),
});

const GeminiExtractionSchema = z.object({
  medicines: z.array(RawMedicineSchema).optional().default([]),
  notes: z.string().nullable().optional().default(null),
});

const SYSTEM_PROMPT = `You are an expert clinical pharmacist assistant helping patients READ handwritten or printed medical prescriptions.
You are strictly a reading aid, NOT a doctor. NEVER silently guess illegible or ambiguous handwriting.

Analyze the attached prescription image and return ONLY a valid JSON object matching this exact schema:
{
  "medicines": [
    {
      "drug": "Medicine name (brand and/or generic if readable)",
      "dose": "Dose/strength per intake (e.g. '500 mg', '1 tablet', '5 ml')",
      "frequency": "Expanded frequency in plain English (NEVER leave raw Latin abbreviations alone)",
      "duration": "Course length (e.g. '7 days', '5 days', or 'As needed' / '' if missing)",
      "instructions": "Timing or food notes (e.g. 'after meals', 'before breakfast', 'at bedtime')",
      "is_prn": false,
      "plain_english": "Short, warm, clear sentence explaining what to take, how much, when, and for how long.",
      "plain_urdu": "Matching short, clear Urdu (اردو) sentence with the exact same meaning and dose details.",
      "confidence": "clear",
      "warning": null,
      "suggested_times": ["08:00", "20:00"]
    }
  ],
  "notes": "Any general handwritten advice or null if none."
}

Mandatory rules:
1. Expand ALL medical shorthand in \`frequency\`, \`plain_english\`, and \`plain_urdu\`:
   - OD / QD -> "once a day" (Urdu: دن میں ایک بار)
   - BD / BID -> "twice a day" (Urdu: دن میں دو بار)
   - TDS / TID -> "3 times a day" (Urdu: دن میں تین بار)
   - QID -> "4 times a day" (Urdu: دن میں چار بار)
   - HS / QHS -> "at night (before sleep)" (Urdu: رات کو سونے سے پہلے)
   - PRN / SOS -> "only if needed" (Urdu: صرف ضرورت پڑنے پر) and set \`"is_prn": true\`
   - AC -> "before meals" (Urdu: کھانے سے پہلے)
   - PC -> "after meals" (Urdu: کھانے کے بعد)
   - STAT -> "immediately (single dose)" (Urdu: فوراً ایک خوراک)
2. \`suggested_times\`:
   - MUST be \`[]\` (empty array) when \`"is_prn": true\`.
   - OD: \`["08:00"]\` (or \`["21:00"]\` if at night/HS)
   - BD: \`["08:00", "20:00"]\`
   - TDS: \`["08:00", "14:00", "21:00"]\`
   - QID: \`["08:00", "12:00", "16:00", "20:00"]\`
3. Handwriting & uncertainty safety rule:
   - If ANY part of the drug name, dose, frequency, or duration is smudged, cursive/ambiguous, partially cut off, or hard to verify, you MUST set \`"confidence": "please_confirm"\` and provide a short, actionable \`"warning"\` such as "Handwriting for the dose/name is unclear — please confirm with your pharmacist before taking."
   - Only set \`"confidence": "clear"\` and \`"warning": null\` when the entire line is unambiguously legible.
4. Generate BOTH \`plain_english\` and accurate, natural \`plain_urdu\` (in Urdu script) for EVERY medicine.
5. If the image does not appear to contain any readable prescription, return \`{"medicines": [], "notes": "No readable prescription medicines detected. Please upload a clearer photo."}\`.
6. Return raw JSON only—no markdown fences, no commentary.`;

export function isGeminiConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY ?? "").trim();
  return Boolean(key) && !key.includes("your_") && !key.includes("placeholder");
}

function stripJsonFences(rawText: string): string {
  const trimmed = rawText.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function normalizeMedicine(
  raw: z.infer<typeof RawMedicineSchema>
): MedicineItem {
  const confidence =
    raw.confidence.trim().toLowerCase() === "clear" ? "clear" : "please_confirm";

  const freqText = raw.frequency.trim();
  const isPrn =
    raw.is_prn ||
    ["only if needed", "prn", "sos", "as needed"].some((tok) =>
      freqText.toLowerCase().includes(tok)
    );

  const suggestedTimes = isPrn
    ? []
    : raw.suggested_times.map((t) => t.trim()).filter(Boolean);

  let warning = raw.warning ? raw.warning.trim() || null : null;
  if (confidence === "please_confirm" && !warning) {
    warning =
      "Handwriting is unclear — please confirm this medicine and dose with your pharmacist.";
  }

  return {
    drug: raw.drug.trim() || "Unreadable medicine",
    dose: raw.dose.trim(),
    frequency: freqText,
    duration: raw.duration.trim(),
    instructions: raw.instructions.trim(),
    is_prn: isPrn,
    plain_english: raw.plain_english.trim(),
    plain_urdu: raw.plain_urdu.trim(),
    confidence,
    warning,
    suggested_times: suggestedTimes,
  };
}

export async function extractPrescriptionFromImage(
  imageBytes: Uint8Array,
  mimeType: string
): Promise<{
  medicines: MedicineItem[];
  notes: string | null;
  rawResult: Record<string, unknown>;
}> {
  if (!isGeminiConfigured()) {
    throw new Error(
      "GEMINI_API_KEY is not configured yet. Set a real key in your root .env file."
    );
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const base64Data = Buffer.from(imageBytes).toString("base64");
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const response = await ai.models.generateContent({
    model,
    contents: [
      { text: SYSTEM_PROMPT },
      {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      },
    ],
    config: {
      responseMimeType: "application/json",
      temperature: 0.1,
    },
  });

  const rawText = response.text ?? "";
  const cleaned = stripJsonFences(rawText);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(
      `Gemini returned invalid JSON: ${
        err instanceof Error ? err.message : "Parse error"
      }`
    );
  }

  const validated = GeminiExtractionSchema.parse(parsedJson);
  const medicines = validated.medicines.map(normalizeMedicine);
  const notes = validated.notes ? validated.notes.trim() || null : null;

  return {
    medicines,
    notes,
    rawResult: parsedJson as Record<string, unknown>,
  };
}

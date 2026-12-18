import json
import re
from typing import Any

from google import genai
from google.genai import types

from config import get_settings
from schemas import MedicineItem

SYSTEM_PROMPT = """You are an expert clinical pharmacist assistant helping patients READ handwritten or printed medical prescriptions.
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
1. Expand ALL medical shorthand in `frequency`, `plain_english`, and `plain_urdu`:
   - OD / QD -> "once a day" (Urdu: دن میں ایک بار)
   - BD / BID -> "twice a day" (Urdu: دن میں دو بار)
   - TDS / TID -> "3 times a day" (Urdu: دن میں تین بار)
   - QID -> "4 times a day" (Urdu: دن میں چار بار)
   - HS / QHS -> "at night (before sleep)" (Urdu: رات کو سونے سے پہلے)
   - PRN / SOS -> "only if needed" (Urdu: صرف ضرورت پڑنے پر) and set `"is_prn": true`
   - AC -> "before meals" (Urdu: کھانے سے پہلے)
   - PC -> "after meals" (Urdu: کھانے کے بعد)
   - STAT -> "immediately (single dose)" (Urdu: فوراً ایک خوراک)
2. `suggested_times`:
   - MUST be `[]` (empty array) when `"is_prn": true`.
   - OD: `["08:00"]` (or `["21:00"]` if at night/HS)
   - BD: `["08:00", "20:00"]`
   - TDS: `["08:00", "14:00", "21:00"]`
   - QID: `["08:00", "12:00", "16:00", "20:00"]`
3. Handwriting & uncertainty safety rule:
   - If ANY part of the drug name, dose, frequency, or duration is smudged, cursive/ambiguous, partially cut off, or hard to verify, you MUST set `"confidence": "please_confirm"` and provide a short, actionable `"warning"` such as "Handwriting for the dose/name is unclear — please confirm with your pharmacist before taking."
   - Only set `"confidence": "clear"` and `"warning": null` when the entire line is unambiguously legible.
4. Generate BOTH `plain_english` and accurate, natural `plain_urdu` (in Urdu script) for EVERY medicine.
5. If the image does not appear to contain any readable prescription, return `{"medicines": [], "notes": "No readable prescription medicines detected. Please upload a clearer photo."}`.
6. Return raw JSON only—no markdown fences, no commentary.
"""


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, flags=re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    return text


def _normalize_medicine(raw: dict[str, Any]) -> MedicineItem:
    confidence_raw = str(raw.get("confidence", "please_confirm")).strip().lower()
    confidence = "clear" if confidence_raw == "clear" else "please_confirm"

    is_prn = bool(raw.get("is_prn", False))
    freq_text = str(raw.get("frequency") or "").strip()
    if any(token in freq_text.lower() for token in ("only if needed", "prn", "sos", "as needed")):
        is_prn = True

    suggested_times_raw = raw.get("suggested_times") or []
    suggested_times = (
        []
        if is_prn
        else [str(t).strip() for t in suggested_times_raw if str(t).strip()]
    )

    warning = raw.get("warning")
    if warning is not None:
        warning = str(warning).strip() or None
    if confidence == "please_confirm" and not warning:
        warning = "Handwriting is unclear — please confirm this medicine and dose with your pharmacist."

    return MedicineItem(
        drug=str(raw.get("drug") or "Unreadable medicine").strip(),
        dose=str(raw.get("dose") or "").strip(),
        frequency=freq_text,
        duration=str(raw.get("duration") or "").strip(),
        instructions=str(raw.get("instructions") or "").strip(),
        is_prn=is_prn,
        plain_english=str(raw.get("plain_english") or "").strip(),
        plain_urdu=str(raw.get("plain_urdu") or "").strip(),
        confidence=confidence,
        warning=warning,
        suggested_times=suggested_times,
    )


def extract_prescription_from_image(
    image_bytes: bytes,
    mime_type: str,
) -> tuple[list[MedicineItem], str | None, dict[str, Any]]:
    """Send image bytes to Google Gemini Vision and parse strict structured JSON."""
    settings = get_settings()
    if not settings.gemini_configured:
        raise RuntimeError(
            "GEMINI_API_KEY is not configured yet. Set a real key in the root .env file."
        )

    client = genai.Client(api_key=settings.gemini_api_key)

    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=[
            SYSTEM_PROMPT,
            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.1,
        ),
    )

    raw_text = response.text or ""
    cleaned = _strip_json_fences(raw_text)

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise ValueError(f"Gemini returned invalid JSON: {exc}") from exc

    if not isinstance(parsed, dict):
        raise ValueError("Gemini response root must be a JSON object.")

    raw_medicines = parsed.get("medicines") or []
    if not isinstance(raw_medicines, list):
        raise ValueError("Gemini response field 'medicines' must be a list.")

    medicines = [
        _normalize_medicine(item)
        for item in raw_medicines
        if isinstance(item, dict)
    ]
    notes_raw = parsed.get("notes")
    notes = str(notes_raw).strip() if notes_raw else None

    return medicines, notes, parsed

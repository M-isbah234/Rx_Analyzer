import type {
  AllergyItem,
  AnalyzeResponse,
  ConfigStatus,
  PrescriptionHistoryItem,
  SafetyCheckResponse,
} from "./types";

async function parseError(response: Response): Promise<string> {
  if (response.status === 413) {
    return "Image is too large for upload. Please try a smaller photo.";
  }
  try {
    const body = await response.json();
    if (body?.detail) return String(body.detail);
  } catch {
    // Fallback to status text
  }
  return response.statusText || `Request failed (${response.status})`;
}

export async function fetchConfigStatus(): Promise<ConfigStatus> {
  const response = await fetch("/api/config-status", {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function analyzePrescription(file: File): Promise<AnalyzeResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/analyze", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function fetchPrescriptions(): Promise<PrescriptionHistoryItem[]> {
  const response = await fetch("/api/prescriptions", {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function fetchPrescriptionById(
  id: string
): Promise<PrescriptionHistoryItem> {
  const response = await fetch(`/api/prescriptions/${id}`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function deletePrescription(id: string): Promise<void> {
  const response = await fetch(`/api/prescriptions/${id}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
}

export async function checkSafety(
  medicines: string[],
  allergies?: string[]
): Promise<SafetyCheckResponse> {
  const response = await fetch("/api/check-safety", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ medicines, allergies }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function synthesizeSpeech(
  text: string,
  language: "en" | "ur"
): Promise<Blob> {
  const response = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.blob();
}

export async function fetchAllergies(): Promise<AllergyItem[]> {
  const response = await fetch("/api/allergies", {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function addAllergy(allergen: string): Promise<AllergyItem> {
  const response = await fetch("/api/allergies", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ allergen }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function deleteAllergy(id: string): Promise<void> {
  const response = await fetch(`/api/allergies/${id}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
}

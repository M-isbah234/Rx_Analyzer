import { getAccessToken } from "./supabase";
import type {
  AllergyItem,
  AnalyzeResponse,
  ConfigStatus,
  PrescriptionHistoryItem,
  SafetyCheckResponse,
} from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(
  /\/+$/,
  ""
);

async function authHeaders(extra?: HeadersInit): Promise<Headers> {
  const headers = new Headers(extra);
  const token = await getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}

async function parseError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (body?.detail) return String(body.detail);
  } catch {
    // Fallback to status text
  }
  return response.statusText || `Request failed (${response.status})`;
}

export async function fetchConfigStatus(): Promise<ConfigStatus> {
  const response = await fetch(`${API_BASE}/api/config-status`, {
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

  const response = await fetch(`${API_BASE}/api/analyze`, {
    method: "POST",
    headers: await authHeaders(),
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function fetchPrescriptions(): Promise<PrescriptionHistoryItem[]> {
  const response = await fetch(`${API_BASE}/api/prescriptions`, {
    headers: await authHeaders(),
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
  const response = await fetch(`${API_BASE}/api/prescriptions/${id}`, {
    headers: await authHeaders(),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function deletePrescription(id: string): Promise<void> {
  const response = await fetch(`${API_BASE}/api/prescriptions/${id}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
}

export async function checkSafety(
  medicines: string[],
  allergies?: string[]
): Promise<SafetyCheckResponse> {
  const response = await fetch(`${API_BASE}/api/check-safety`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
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
  const response = await fetch(`${API_BASE}/api/tts`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ text, language }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.blob();
}

export async function fetchAllergies(): Promise<AllergyItem[]> {
  const response = await fetch(`${API_BASE}/api/allergies`, {
    headers: await authHeaders(),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function addAllergy(allergen: string): Promise<AllergyItem> {
  const response = await fetch(`${API_BASE}/api/allergies`, {
    method: "POST",
    headers: await authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ allergen }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return response.json();
}

export async function deleteAllergy(id: string): Promise<void> {
  const response = await fetch(`${API_BASE}/api/allergies/${id}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
}

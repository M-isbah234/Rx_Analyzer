export type ConfidenceLevel = "clear" | "please_confirm";

export interface MedicineItem {
  id?: string | null;
  prescription_id?: string | null;
  drug: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions: string;
  is_prn: boolean;
  plain_english: string;
  plain_urdu: string;
  confidence: ConfidenceLevel;
  warning: string | null;
  suggested_times: string[];
}

export interface SafetyWarning {
  type: "allergy" | "interaction";
  severity: "high" | "medium" | "low";
  drugs: string[];
  message: string;
}

export interface AnalyzeResponse {
  id: string;
  user_id: string;
  image_path: string;
  signed_url: string | null;
  created_at: string;
  medicine_count: number;
  has_flagged_items: boolean;
  medicines: MedicineItem[];
  safety_warnings: SafetyWarning[];
  notes: string | null;
  disclaimer: string;
}

export interface PrescriptionHistoryItem {
  id: string;
  user_id: string;
  image_path: string;
  signed_url: string | null;
  created_at: string;
  medicine_count: number;
  has_flagged_items: boolean;
  medicines: MedicineItem[];
  notes?: string | null;
  disclaimer: string;
}

export interface ConfigStatus {
  gemini_configured: boolean;
  supabase_configured: boolean;
}

export interface SafetyCheckResponse {
  warnings: SafetyWarning[];
  checked_allergies: string[];
  checked_medicines: string[];
  disclaimer: string;
}

export interface AllergyItem {
  id: string;
  user_id: string;
  allergen: string;
  created_at?: string | null;
}

export const SAFETY_DISCLAIMER =
  "A reading aid, not medical advice. Always confirm with your pharmacist or doctor.";

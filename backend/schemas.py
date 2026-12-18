from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

SAFETY_DISCLAIMER = (
    "A reading aid, not medical advice. "
    "Always confirm with your pharmacist or doctor."
)


class MedicineItem(BaseModel):
    """Structured extracted medicine item matching the frontend contract."""

    id: UUID | None = None
    prescription_id: UUID | None = None
    drug: str = Field(..., description="Medicine name (brand and/or generic)")
    dose: str = Field(default="", description="Strength/dose per intake, e.g. 500 mg")
    frequency: str = Field(
        default="",
        description="Expanded frequency (e.g. twice a day, not just BD)",
    )
    duration: str = Field(default="", description="Course duration, e.g. 7 days")
    instructions: str = Field(
        default="",
        description="Additional instructions such as after meals or before sleep",
    )
    is_prn: bool = Field(
        default=False,
        description="True when medicine is taken only if needed (PRN/SOS)",
    )
    plain_english: str = Field(
        default="",
        description="Simple patient-friendly explanation in English",
    )
    plain_urdu: str = Field(
        default="",
        description="Simple patient-friendly explanation in Urdu",
    )
    confidence: Literal["clear", "please_confirm"] = Field(
        default="please_confirm",
        description="Confidence flag; uncertain handwriting must be please_confirm",
    )
    warning: str | None = Field(
        default=None,
        description="Pharmacist confirmation warning when confidence is please_confirm",
    )
    suggested_times: list[str] = Field(
        default_factory=list,
        description="Suggested 24-hour times e.g. ['08:00', '20:00']; empty if is_prn",
    )


class SafetyWarning(BaseModel):
    """Allergy or drug-interaction warning."""

    type: Literal["allergy", "interaction"]
    severity: Literal["high", "medium", "low"] = "high"
    drugs: list[str] = Field(default_factory=list)
    message: str


class AnalyzeResponse(BaseModel):
    """Response returned by POST /api/analyze."""

    id: UUID
    user_id: UUID
    image_path: str
    signed_url: str | None = None
    created_at: datetime
    medicine_count: int
    has_flagged_items: bool
    medicines: list[MedicineItem] = Field(default_factory=list)
    safety_warnings: list[SafetyWarning] = Field(default_factory=list)
    notes: str | None = None
    disclaimer: str = SAFETY_DISCLAIMER


class PrescriptionHistoryItem(BaseModel):
    """Item returned in GET /api/prescriptions and GET /api/prescriptions/{id}."""

    id: UUID
    user_id: UUID
    image_path: str
    signed_url: str | None = None
    created_at: datetime
    medicine_count: int
    has_flagged_items: bool
    medicines: list[MedicineItem] = Field(default_factory=list)
    notes: str | None = None
    disclaimer: str = SAFETY_DISCLAIMER


class DeletePrescriptionResponse(BaseModel):
    """Response returned by DELETE /api/prescriptions/{id}."""

    deleted: bool
    id: UUID
    image_deleted: bool


class TTSRequest(BaseModel):
    """Request body for POST /api/tts."""

    text: str = Field(..., min_length=1, max_length=5000)
    language: Literal["en", "ur"]


class SafetyCheckRequest(BaseModel):
    """Request body for POST /api/check-safety."""

    medicines: list[str] = Field(default_factory=list)
    allergies: list[str] | None = Field(
        default=None,
        description="Optional extra allergies; saved user_allergies are always checked too.",
    )


class SafetyCheckResponse(BaseModel):
    """Response returned by POST /api/check-safety."""

    warnings: list[SafetyWarning] = Field(default_factory=list)
    checked_allergies: list[str] = Field(default_factory=list)
    checked_medicines: list[str] = Field(default_factory=list)
    disclaimer: str = SAFETY_DISCLAIMER


class AllergyItem(BaseModel):
    """Saved user allergy record."""

    id: UUID
    user_id: UUID
    allergen: str
    created_at: datetime | None = None


class AllergyCreateRequest(BaseModel):
    """Request body for POST /api/allergies."""

    allergen: str = Field(..., min_length=1, max_length=120)

from functools import lru_cache
from typing import Any
from uuid import UUID, uuid4

from supabase import Client, create_client

from config import get_settings
from schemas import MedicineItem

MIME_TO_EXT = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}


@lru_cache
def get_supabase_client() -> Client:
    """Create a singleton Supabase service-role client for backend operations.

    All user scoping (`user_id`) is explicitly enforced in every query and storage path
    after verifying the caller's JWT in `auth.get_current_user`.
    """
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured."
        )
    return create_client(settings.supabase_url, settings.supabase_service_role_key)


def upload_prescription_image(
    user_id: UUID,
    image_bytes: bytes,
    content_type: str,
) -> str:
    """Upload image bytes to `{user_id}/{uuid}.{ext}` in the private bucket."""
    settings = get_settings()
    client = get_supabase_client()

    ext = MIME_TO_EXT.get(content_type.lower(), "jpg")
    image_path = f"{user_id}/{uuid4()}.{ext}"

    client.storage.from_(settings.storage_bucket).upload(
        path=image_path,
        file=image_bytes,
        file_options={
            "content-type": content_type,
            "upsert": "false",
        },
    )
    return image_path


def create_signed_url(image_path: str, expires_in: int | None = None) -> str | None:
    """Generate a short-lived signed URL for a private prescription image."""
    settings = get_settings()
    client = get_supabase_client()
    ttl = expires_in or settings.signed_url_ttl_seconds

    try:
        result = client.storage.from_(settings.storage_bucket).create_signed_url(
            image_path, ttl
        )
    except Exception:
        return None

    if isinstance(result, dict):
        return (
            result.get("signedURL")
            or result.get("signedUrl")
            or result.get("signed_url")
        )
    return None


def delete_prescription_image(image_path: str) -> bool:
    """Remove an image object from the private Supabase Storage bucket."""
    settings = get_settings()
    client = get_supabase_client()
    try:
        client.storage.from_(settings.storage_bucket).remove([image_path])
        return True
    except Exception:
        return False


def save_prescription_record(
    user_id: UUID,
    image_path: str,
    medicines: list[MedicineItem],
    raw_result: dict[str, Any],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Insert a prescription row and its extracted medicine rows into PostgreSQL."""
    client = get_supabase_client()
    has_flagged = any(m.confidence == "please_confirm" for m in medicines)

    prescription_insert = {
        "user_id": str(user_id),
        "image_path": image_path,
        "medicine_count": len(medicines),
        "has_flagged_items": has_flagged,
        "raw_result": raw_result,
    }

    rx_response = (
        client.table("prescriptions")
        .insert(prescription_insert)
        .execute()
    )
    if not rx_response.data:
        raise RuntimeError("Failed to save prescription record to database.")

    prescription_row = rx_response.data[0]
    prescription_id = prescription_row["id"]

    saved_medicines: list[dict[str, Any]] = []
    if medicines:
        medicine_rows = [
            {
                "prescription_id": prescription_id,
                "user_id": str(user_id),
                "drug": med.drug,
                "dose": med.dose,
                "frequency": med.frequency,
                "duration": med.duration,
                "instructions": med.instructions,
                "is_prn": med.is_prn,
                "plain_english": med.plain_english,
                "plain_urdu": med.plain_urdu,
                "confidence": med.confidence,
                "warning": med.warning,
                "suggested_times": med.suggested_times,
            }
            for med in medicines
        ]
        med_response = client.table("medicines").insert(medicine_rows).execute()
        saved_medicines = med_response.data or []

    return prescription_row, saved_medicines


def list_user_prescriptions(user_id: UUID) -> list[dict[str, Any]]:
    """Fetch all prescriptions for a user (newest first) with nested medicines."""
    client = get_supabase_client()

    rx_response = (
        client.table("prescriptions")
        .select("*")
        .eq("user_id", str(user_id))
        .order("created_at", desc=True)
        .execute()
    )
    prescriptions = rx_response.data or []
    if not prescriptions:
        return []

    rx_ids = [row["id"] for row in prescriptions]
    med_response = (
        client.table("medicines")
        .select("*")
        .eq("user_id", str(user_id))
        .in_("prescription_id", rx_ids)
        .execute()
    )
    meds_by_rx: dict[str, list[dict[str, Any]]] = {}
    for med in med_response.data or []:
        meds_by_rx.setdefault(med["prescription_id"], []).append(med)

    for row in prescriptions:
        row["medicines"] = meds_by_rx.get(row["id"], [])
    return prescriptions


def get_user_prescription(user_id: UUID, prescription_id: UUID) -> dict[str, Any] | None:
    """Fetch a single prescription owned by `user_id` with its medicines."""
    client = get_supabase_client()

    rx_response = (
        client.table("prescriptions")
        .select("*")
        .eq("id", str(prescription_id))
        .eq("user_id", str(user_id))
        .limit(1)
        .execute()
    )
    if not rx_response.data:
        return None

    row = rx_response.data[0]
    med_response = (
        client.table("medicines")
        .select("*")
        .eq("prescription_id", str(prescription_id))
        .eq("user_id", str(user_id))
        .execute()
    )
    row["medicines"] = med_response.data or []
    return row


def delete_user_prescription(user_id: UUID, prescription_id: UUID) -> tuple[bool, bool]:
    """Delete a user's prescription record and its Storage image.

    Returns (record_deleted, image_deleted).
    """
    client = get_supabase_client()
    existing = (
        client.table("prescriptions")
        .select("id, image_path")
        .eq("id", str(prescription_id))
        .eq("user_id", str(user_id))
        .limit(1)
        .execute()
    )
    if not existing.data:
        return False, False

    image_path = existing.data[0].get("image_path")
    client.table("prescriptions").delete().eq("id", str(prescription_id)).eq(
        "user_id", str(user_id)
    ).execute()

    image_deleted = delete_prescription_image(image_path) if image_path else False
    return True, image_deleted


def get_user_allergies(user_id: UUID) -> list[dict[str, Any]]:
    """Fetch saved allergies for `user_id`."""
    client = get_supabase_client()
    response = (
        client.table("user_allergies")
        .select("*")
        .eq("user_id", str(user_id))
        .execute()
    )
    return response.data or []


def add_user_allergy(user_id: UUID, allergen: str) -> dict[str, Any]:
    """Insert or return an existing allergy for `user_id`."""
    client = get_supabase_client()
    cleaned = allergen.strip()
    response = (
        client.table("user_allergies")
        .upsert(
            {"user_id": str(user_id), "allergen": cleaned},
            on_conflict="user_id,allergen",
        )
        .execute()
    )
    if not response.data:
        raise RuntimeError("Failed to save allergen.")
    return response.data[0]


def delete_user_allergy(user_id: UUID, allergy_id: UUID) -> bool:
    """Delete a saved allergy owned by `user_id`."""
    client = get_supabase_client()
    existing = (
        client.table("user_allergies")
        .select("id")
        .eq("id", str(allergy_id))
        .eq("user_id", str(user_id))
        .limit(1)
        .execute()
    )
    if not existing.data:
        return False
    client.table("user_allergies").delete().eq("id", str(allergy_id)).eq(
        "user_id", str(user_id)
    ).execute()
    return True

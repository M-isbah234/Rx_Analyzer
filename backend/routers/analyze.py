from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from auth import AuthenticatedUser, get_current_user
from config import Settings, get_settings
from schemas import AnalyzeResponse, MedicineItem
from services.gemini_vision import extract_prescription_from_image
from services.safety_service import check_safety
from services.supabase_service import (
    create_signed_url,
    delete_prescription_image,
    get_user_allergies,
    save_prescription_record,
    upload_prescription_image,
)

router = APIRouter()

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and analyze a prescription image",
)
async def analyze_prescription(
    file: UploadFile = File(..., description="Prescription image (JPEG, PNG, WEBP, max 10 MB)"),
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> AnalyzeResponse:
    """Validate upload, store in private Supabase Storage, extract with Gemini Vision, and persist."""
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Please upload a JPEG, PNG, or WEBP image.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(image_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds the 10 MB maximum upload size.",
        )

    normalized_mime = "image/jpeg" if content_type == "image/jpg" else content_type

    # 1. Extract structured medicines via Google Gemini Vision
    try:
        medicines, notes, raw_result = extract_prescription_from_image(
            image_bytes=image_bytes,
            mime_type=normalized_mime,
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not parse prescription extraction response: {exc}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gemini Vision extraction failed: {exc}",
        ) from exc

    # 2. Upload image to private Supabase Storage under {user_id}/{uuid}.{ext}
    try:
        image_path = upload_prescription_image(
            user_id=user.user_id,
            image_bytes=image_bytes,
            content_type=normalized_mime,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to upload prescription image to storage: {exc}",
        ) from exc

    # 3. Persist prescription and medicines rows (clean up uploaded image on failure)
    try:
        rx_row, med_rows = save_prescription_record(
            user_id=user.user_id,
            image_path=image_path,
            medicines=medicines,
            raw_result=raw_result,
        )
    except Exception as exc:
        delete_prescription_image(image_path)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save prescription record: {exc}",
        ) from exc

    # 4. Generate short-lived signed URL for immediate display
    signed_url = create_signed_url(image_path)

    # 5. Run automatic allergy & interaction safety check
    safety_warnings = []
    try:
        saved_allergies = [row["allergen"] for row in get_user_allergies(user.user_id)]
        safety_warnings = check_safety(
            medicines=[m.drug for m in medicines],
            allergies=saved_allergies,
        )
    except Exception:
        safety_warnings = []

    saved_med_models = [MedicineItem(**row) for row in med_rows] if med_rows else medicines

    return AnalyzeResponse(
        id=rx_row["id"],
        user_id=rx_row["user_id"],
        image_path=rx_row["image_path"],
        signed_url=signed_url,
        created_at=rx_row["created_at"],
        medicine_count=rx_row["medicine_count"],
        has_flagged_items=rx_row["has_flagged_items"],
        medicines=saved_med_models,
        safety_warnings=safety_warnings,
        notes=notes,
    )

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from auth import AuthenticatedUser, get_current_user
from schemas import (
    DeletePrescriptionResponse,
    MedicineItem,
    PrescriptionHistoryItem,
)
from services.supabase_service import (
    create_signed_url,
    delete_user_prescription,
    get_user_prescription,
    list_user_prescriptions,
)

router = APIRouter()


def _serialize_prescription(row: dict) -> PrescriptionHistoryItem:
    signed_url = create_signed_url(row["image_path"]) if row.get("image_path") else None
    medicines = [MedicineItem(**med) for med in row.get("medicines", [])]
    raw_result = row.get("raw_result")
    notes = raw_result.get("notes") if isinstance(raw_result, dict) else None
    return PrescriptionHistoryItem(
        id=row["id"],
        user_id=row["user_id"],
        image_path=row["image_path"],
        signed_url=signed_url,
        created_at=row["created_at"],
        medicine_count=row.get("medicine_count", len(medicines)),
        has_flagged_items=bool(row.get("has_flagged_items", False)),
        medicines=medicines,
        notes=str(notes).strip() if notes else None,
    )


@router.get(
    "/prescriptions",
    response_model=list[PrescriptionHistoryItem],
    summary="List authenticated user's prescription history",
)
async def list_prescriptions(
    user: AuthenticatedUser = Depends(get_current_user),
) -> list[PrescriptionHistoryItem]:
    """Return saved prescriptions (newest first) with fresh signed image URLs."""
    try:
        rows = list_user_prescriptions(user.user_id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load prescription history: {exc}",
        ) from exc

    return [_serialize_prescription(row) for row in rows]


@router.get(
    "/prescriptions/{prescription_id}",
    response_model=PrescriptionHistoryItem,
    summary="Fetch a single prescription by ID",
)
async def get_prescription(
    prescription_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
) -> PrescriptionHistoryItem:
    """Return a single prescription owned by the authenticated user with a fresh signed URL."""
    try:
        row = get_user_prescription(user.user_id, prescription_id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch prescription: {exc}",
        ) from exc

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription not found.",
        )

    return _serialize_prescription(row)


@router.delete(
    "/prescriptions/{prescription_id}",
    response_model=DeletePrescriptionResponse,
    summary="Delete a prescription and its stored image",
)
async def delete_prescription(
    prescription_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
) -> DeletePrescriptionResponse:
    """Delete a prescription owned by the user and remove its Storage object."""
    try:
        deleted, image_deleted = delete_user_prescription(user.user_id, prescription_id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete prescription: {exc}",
        ) from exc

    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prescription not found.",
        )

    return DeletePrescriptionResponse(
        deleted=True,
        id=prescription_id,
        image_deleted=image_deleted,
    )

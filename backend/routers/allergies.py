from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from auth import AuthenticatedUser, get_current_user
from schemas import AllergyCreateRequest, AllergyItem
from services.supabase_service import (
    add_user_allergy,
    delete_user_allergy,
    get_user_allergies,
)

router = APIRouter()


@router.get(
    "/allergies",
    response_model=list[AllergyItem],
    summary="List authenticated user's saved allergies",
)
async def list_allergies(
    user: AuthenticatedUser = Depends(get_current_user),
) -> list[AllergyItem]:
    try:
        rows = get_user_allergies(user.user_id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load allergies: {exc}",
        ) from exc
    return [AllergyItem(**row) for row in rows]


@router.post(
    "/allergies",
    response_model=AllergyItem,
    status_code=status.HTTP_201_CREATED,
    summary="Save an allergen to the user's profile",
)
async def create_allergy(
    payload: AllergyCreateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> AllergyItem:
    try:
        row = add_user_allergy(user.user_id, payload.allergen)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save allergy: {exc}",
        ) from exc
    return AllergyItem(**row)


@router.delete(
    "/allergies/{allergy_id}",
    summary="Delete a saved allergen",
)
async def remove_allergy(
    allergy_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, bool]:
    try:
        deleted = delete_user_allergy(user.user_id, allergy_id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete allergy: {exc}",
        ) from exc
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Allergy record not found.",
        )
    return {"deleted": True}

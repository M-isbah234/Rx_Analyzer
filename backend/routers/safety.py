from fastapi import APIRouter, Depends, HTTPException, status

from auth import AuthenticatedUser, get_current_user
from schemas import SafetyCheckRequest, SafetyCheckResponse
from services.safety_service import check_safety
from services.supabase_service import get_user_allergies

router = APIRouter()


@router.post(
    "/check-safety",
    response_model=SafetyCheckResponse,
    summary="Check medicines for allergies, duplicates, and drug interactions",
)
async def check_prescription_safety(
    payload: SafetyCheckRequest,
    user: AuthenticatedUser = Depends(get_current_user),
) -> SafetyCheckResponse:
    """Combine user's saved allergies from Supabase with optional request allergies and run safety checks."""
    saved_allergies: list[str] = []
    try:
        rows = get_user_allergies(user.user_id)
        saved_allergies = [row["allergen"] for row in rows if row.get("allergen")]
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load saved allergies: {exc}",
        ) from exc

    combined_allergies = list(
        dict.fromkeys(
            [a.strip() for a in (saved_allergies + (payload.allergies or [])) if a.strip()]
        )
    )

    warnings = check_safety(
        medicines=payload.medicines,
        allergies=combined_allergies,
    )

    return SafetyCheckResponse(
        warnings=warnings,
        checked_allergies=combined_allergies,
        checked_medicines=payload.medicines,
    )

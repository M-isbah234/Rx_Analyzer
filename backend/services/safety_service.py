import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from schemas import SafetyWarning

INTERACTIONS_PATH = Path(__file__).resolve().parent.parent / "data" / "interactions.json"


@lru_cache
def load_interactions_data() -> dict[str, Any]:
    with INTERACTIONS_PATH.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def _match_canonical_ingredients(
    medicine_name: str,
    aliases: dict[str, list[str]],
) -> set[str]:
    lower = medicine_name.lower()
    matched: set[str] = set()
    for canonical, terms in aliases.items():
        if canonical in lower or any(term in lower for term in terms):
            matched.add(canonical)
    return matched


def check_safety(
    medicines: list[str],
    allergies: list[str],
) -> list[SafetyWarning]:
    """Check extracted medicines against saved allergies, duplicates, and known interactions."""
    data = load_interactions_data()
    aliases: dict[str, list[str]] = data.get("ingredient_aliases", {})
    rules: list[dict[str, Any]] = data.get("interactions", [])

    cleaned_meds = [m.strip() for m in medicines if m and m.strip()]
    cleaned_allergies = [a.strip() for a in allergies if a and a.strip()]

    # Map each input medicine string to matched canonical ingredient keys
    med_ingredients: list[tuple[str, set[str]]] = [
        (med, _match_canonical_ingredients(med, aliases))
        for med in cleaned_meds
    ]

    warnings: list[SafetyWarning] = []
    seen_keys: set[tuple[str, tuple[str, ...], str]] = set()

    def _add_warning(warning: SafetyWarning) -> None:
        key = (warning.type, tuple(sorted(warning.drugs)), warning.message)
        if key not in seen_keys:
            seen_keys.add(key)
            warnings.append(warning)

    # 1. Allergy checks
    for allergen in cleaned_allergies:
        allergen_lower = allergen.lower()
        allergen_canonicals = _match_canonical_ingredients(allergen, aliases)
        for med, med_canonicals in med_ingredients:
            direct_hit = allergen_lower in med.lower()
            class_hit = bool(allergen_canonicals & med_canonicals)
            if direct_hit or class_hit:
                _add_warning(
                    SafetyWarning(
                        type="allergy",
                        severity="high",
                        drugs=[med],
                        message=(
                            f"Possible allergy alert: '{med}' may relate to your saved "
                            f"allergy '{allergen}'. Do NOT take until confirmed with your "
                            f"doctor or pharmacist."
                        ),
                    )
                )

    # 2. Duplicate active-ingredient checks
    ingredient_to_meds: dict[str, list[str]] = {}
    for med, canonicals in med_ingredients:
        for key in canonicals:
            # Avoid flagging broad allergy classes (like penicillin) as duplicate exact drug
            if key in {"penicillin", "cephalosporin", "sulfa"}:
                continue
            ingredient_to_meds.setdefault(key, []).append(med)

    for ingredient, meds in ingredient_to_meds.items():
        if len(meds) > 1:
            _add_warning(
                SafetyWarning(
                    type="interaction",
                    severity="high",
                    drugs=meds,
                    message=(
                        f"Possible duplicate ingredient ({ingredient}) across: "
                        f"{', '.join(meds)}. Taking both may cause an accidental double "
                        f"dose — confirm with your pharmacist."
                    ),
                )
            )

    # 3. Known drug-drug interaction rules
    for rule in rules:
        group_a = set(rule.get("group_a", []))
        group_b = set(rule.get("group_b", []))
        severity = rule.get("severity", "medium")
        message = rule.get("message", "Possible drug interaction — confirm with your pharmacist.")

        meds_a = [med for med, cset in med_ingredients if cset & group_a]
        meds_b = [med for med, cset in med_ingredients if cset & group_b]

        if not meds_a or not meds_b:
            continue

        # Ensure the interaction involves at least two distinct entries
        pair_candidates: list[str] = []
        for ma in meds_a:
            for mb in meds_b:
                if ma.lower() != mb.lower():
                    pair_candidates = [ma, mb]
                    break
            if pair_candidates:
                break

        if pair_candidates:
            _add_warning(
                SafetyWarning(
                    type="interaction",
                    severity=severity,
                    drugs=sorted(set(pair_candidates)),
                    message=message,
                )
            )

    return warnings

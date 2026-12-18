import interactionsData from "@/data/interactions.json";
import type { SafetyWarning } from "./types";

interface InteractionRule {
  group_a: string[];
  group_b: string[];
  severity: "high" | "medium" | "low";
  message: string;
}

const aliases = interactionsData.ingredient_aliases as Record<string, string[]>;
const rules = interactionsData.interactions as InteractionRule[];

function matchCanonicalIngredients(medicineName: string): Set<string> {
  const lower = medicineName.toLowerCase();
  const matched = new Set<string>();
  for (const [canonical, terms] of Object.entries(aliases)) {
    if (
      lower.includes(canonical) ||
      terms.some((term) => lower.includes(term))
    ) {
      matched.add(canonical);
    }
  }
  return matched;
}

export function checkSafety(
  medicines: string[],
  allergies: string[]
): SafetyWarning[] {
  const cleanedMeds = medicines.map((m) => m.trim()).filter(Boolean);
  const cleanedAllergies = allergies.map((a) => a.trim()).filter(Boolean);

  const medIngredients = cleanedMeds.map((med) => ({
    med,
    canonicals: matchCanonicalIngredients(med),
  }));

  const warnings: SafetyWarning[] = [];
  const seenKeys = new Set<string>();

  const addWarning = (w: SafetyWarning) => {
    const key = `${w.type}|${[...w.drugs].sort().join(",")}|${w.message}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      warnings.push(w);
    }
  };

  // 1. Allergy checks
  for (const allergen of cleanedAllergies) {
    const allergenLower = allergen.toLowerCase();
    const allergenCanonicals = matchCanonicalIngredients(allergen);

    for (const { med, canonicals } of medIngredients) {
      const directHit = med.toLowerCase().includes(allergenLower);
      const classHit = [...allergenCanonicals].some((c) => canonicals.has(c));
      if (directHit || classHit) {
        addWarning({
          type: "allergy",
          severity: "high",
          drugs: [med],
          message: `Possible allergy alert: '${med}' may relate to your saved allergy '${allergen}'. Do NOT take until confirmed with your doctor or pharmacist.`,
        });
      }
    }
  }

  // 2. Duplicate active-ingredient checks
  const ingredientToMeds = new Map<string, string[]>();
  const broadClasses = new Set(["penicillin", "cephalosporin", "sulfa"]);

  for (const { med, canonicals } of medIngredients) {
    for (const key of canonicals) {
      if (broadClasses.has(key)) continue;
      const list = ingredientToMeds.get(key) ?? [];
      list.push(med);
      ingredientToMeds.set(key, list);
    }
  }

  for (const [ingredient, meds] of ingredientToMeds.entries()) {
    if (meds.length > 1) {
      addWarning({
        type: "interaction",
        severity: "high",
        drugs: meds,
        message: `Possible duplicate ingredient (${ingredient}) across: ${meds.join(
          ", "
        )}. Taking both may cause an accidental double dose — confirm with your pharmacist.`,
      });
    }
  }

  // 3. Known drug-drug interactions
  for (const rule of rules) {
    const groupA = new Set(rule.group_a);
    const groupB = new Set(rule.group_b);

    const medsA = medIngredients
      .filter(({ canonicals }) => [...canonicals].some((c) => groupA.has(c)))
      .map((item) => item.med);
    const medsB = medIngredients
      .filter(({ canonicals }) => [...canonicals].some((c) => groupB.has(c)))
      .map((item) => item.med);

    if (medsA.length === 0 || medsB.length === 0) continue;

    let pair: string[] | null = null;
    for (const ma of medsA) {
      for (const mb of medsB) {
        if (ma.toLowerCase() !== mb.toLowerCase()) {
          pair = [ma, mb];
          break;
        }
      }
      if (pair) break;
    }

    if (pair) {
      addWarning({
        type: "interaction",
        severity: rule.severity,
        drugs: Array.from(new Set(pair)).sort(),
        message: rule.message,
      });
    }
  }

  return warnings;
}

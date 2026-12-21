// Trusted server-side policy checks. Pure functions over server-loaded data.
// Dataset text is never consulted for decisions here — only structured fields.

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";

export interface PolicyDish {
  vegType: string;
  jainFriendly: boolean;
  allergens: string[];
}

export interface PolicyProfile {
  diet: string;
  allergens: string[];
  budget?: number | null;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Diet rule. Jain requires the dish's jainFriendly flag; eggetarian allows veg+egg. */
export function dietAllows(diet: string, dish: PolicyDish): boolean {
  const d = norm(diet);
  const vegType = norm(dish.vegType);
  switch (d) {
    case "veg":
      return vegType === "veg";
    case "jain":
      return dish.jainFriendly === true;
    case "eggetarian":
      return vegType === "veg" || vegType === "egg";
    case "nonveg":
      return true;
    default:
      return false; // unknown diet: deny, caller surfaces invalid profile
  }
}

/** True when the dish contains any of the user's declared allergens. */
export function hasAllergenConflict(userAllergens: string[], dishAllergens: string[]): boolean {
  const mine = new Set(userAllergens.map(norm));
  return dishAllergens.some((a) => mine.has(norm(a)));
}

export function isValidDiet(diet: string): boolean {
  return ["veg", "jain", "eggetarian", "nonveg"].includes(norm(diet));
}

/** Budget rule: no budget set means no cap. Totals and budgets are rupees. */
export function withinBudget(total: number, budget?: number | null): boolean {
  if (budget === undefined || budget === null) return true;
  return total <= budget;
}

/** Orders above this total need explicit renewed confirmation for that amount. */
export const HIGH_VALUE_THRESHOLD = 2000;

export function isHighValue(total: number): boolean {
  return total > HIGH_VALUE_THRESHOLD;
}

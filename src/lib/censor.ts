import badwords from "./badwords.json";

const CENSOR_CHAR = "*";
const CENSOR_LENGTH = 7;
const cachedReplacement = CENSOR_CHAR.repeat(CENSOR_LENGTH);

/**
 * Sort bad words by length (longest first) to avoid partial matching issues.
 * Build a single regex that matches all bad words case-insensitively.
 */
const sortedBadwords = [...badwords].sort((a, b) => b.length - a.length);
const badwordPattern = new RegExp(
  sortedBadwords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
  "gi"
);

export interface CensorResult {
  text: string;
  censored: boolean;
}

/**
 * Censor bad words in a string by replacing them with "*******".
 * Preserves original casing of surrounding text.
 * Returns both the censored text and a flag indicating if any words were censored.
 */
export function censorText(text: string): CensorResult {
  if (!text) return { text, censored: false };
  const result = text.replace(badwordPattern, () => cachedReplacement);
  return {
    text: result,
    censored: result !== text,
  };
}

/**
 * Censor all specified string fields in an object.
 * Returns a new object with censored text fields.
 */
export function censorFields<T extends Record<string, unknown>>(obj: T, fields: (keyof T)[]): T {
  const result = { ...obj };
  for (const field of fields) {
    const val = result[field];
    if (typeof val === "string") {
      (result as any)[field] = censorText(val).text;
    }
  }
  return result;
}

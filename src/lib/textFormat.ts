const PRESERVED_UPPERCASE_TOKENS = new Set([
  "TATA",
  "AIG",
  "IFFCO",
  "TOKIO",
  "HDFC",
  "ERGO",
  "ICICI",
  "SBI",
  "PVT",
  "LTD",
  "LLP",
  "NIC",
  "OIC",
  "UIIC",
  "NIACL",
  "HP",
  "EV",
  "SUV",
  "ZXI",
  "VXI",
  "LXI",
  "BXI",
  "ZX",
  "SX",
  "DX",
  "BS6",
  "GST",
  "RTO",
  "RC",
  "DL",
  "NEFT",
  "IMD",
  "IDV",
  "OD",
  "TP",
  "CEO",
  "MD",
  "VW",
  "MG",
  "BMW",
  "CNG",
  "AMT",
]);

const LOWERCASE_MINOR_WORDS = new Set(["of", "and", "in", "on", "at", "to", "for", "by", "with"]);

/**
 * Converts text into clean Title Case while preserving corporate/insurance
 * acronyms (e.g., TATA AIG, IFFCO TOKIO, PVT, LTD, LLP, NIC, OIC, UIIC, NIACL, HP, EV).
 */
export function formatTitleCase(value: string): string {
  const collapsed = value.trim().replace(/\s+/g, " ");
  if (!collapsed) return "";

  const words = collapsed.split(" ");
  return words
    .map((rawWord, idx) => {
      // Preserve leading/trailing punctuation such as "(ev)" or "ltd."
      const match = rawWord.match(/^([^a-zA-Z0-9]*)([a-zA-Z0-9.-]+)([^a-zA-Z0-9]*)$/);
      if (!match) return rawWord;
      const [, prefix, core, suffix] = match;

      // Handle dotted acronyms like "P.V.T." or hyphenated segments
      if (core.includes("-")) {
        const parts = core.split("-").map((part) => formatSingleToken(part, idx > 0 && idx < words.length - 1));
        return `${prefix}${parts.join("-")}${suffix}`;
      }

      const formatted = formatSingleToken(core, idx > 0 && idx < words.length - 1);
      return `${prefix}${formatted}${suffix}`;
    })
    .join(" ");
}

function formatSingleToken(token: string, isMiddleWord: boolean): string {
  const upper = token.toUpperCase();
  const strippedDots = upper.replace(/\./g, "");
  if (PRESERVED_UPPERCASE_TOKENS.has(upper) || PRESERVED_UPPERCASE_TOKENS.has(strippedDots)) {
    return upper;
  }
  const lower = token.toLowerCase();
  if (isMiddleWord && LOWERCASE_MINOR_WORDS.has(lower)) {
    return lower;
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Formats identifier fields (Vehicle No, Claim Number, Report Ref Number)
 * to clean uppercase with trimmed/collapsed whitespace.
 */
export function formatIdentifier(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

export function formatNullableTitleCase(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s ? formatTitleCase(s) : null;
}

export function formatNullableIdentifier(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s ? formatIdentifier(s) : null;
}

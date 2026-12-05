/**
 * Text as words to match: lower case, accents and punctuation gone, so "Café Lula," matches "cafe lula".
 * Letters of every script stay, so Korean and Chinese names match too.
 */
export function matchingText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

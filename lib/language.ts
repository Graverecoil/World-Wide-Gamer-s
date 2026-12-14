const PATTERNS = [
  /\b(?:mother)?f+[\W_]*u+[\W_]*c+[\W_]*k+(?:er|ers|ing|ed|s)?\b/i,
  /\bf+[\W_]*u+[\W_]*k+\b/i,
  /\bf+[\W_]*u+[\W_]*q+\b/i,
  /\bf+[\W_]*c+[\W_]*k+\b/i,
  /\bph+[\W_]*u+[\W_]*c+[\W_]*k+(?:er|ers|ing|ed|s)?\b/i,
  /\b(?:bull|dip)?sh+[\W_]*[iy]+[\W_]*t+(?:ty|s|ting|ter|head)?\b/i,
  /\bb+[\W_]*i+[\W_]*a?[\W_]*t+[\W_]*c+[\W_]*h+(?:es|y|ing)?\b/i,
  /\b(?:dumb|bad|jack)?a+[\W_]*s+[\W_]*s+(?:hole|holes|es|hat)?\b/i,
  /\bb+[\W_]*a+[\W_]*s+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d+(?:s)?\b/i,
  /\bd+[\W_]*a+[\W_]*m+[\W_]*n+(?:ed|it)?\b/i,
  /\bd+[\W_]*a+[\W_]*m+[\W_]*m+[\W_]*i+[\W_]*t+\b/i,
  /\bc+[\W_]*u+[\W_]*n+[\W_]*t+(?:s|ing)?\b/i,
  /\bd+[\W_]*i+[\W_]*c+[\W_]*k+(?:s|head|ed)?\b/i,
  /\bc+[\W_]*o+[\W_]*c+[\W_]*k+(?:s|head)?\b/i,
  /\bp+[\W_]*i+[\W_]*s+[\W_]*s+(?:ed|ing|er|es)?\b/i,
  /\bs+[\W_]*l+[\W_]*u+[\W_]*t+(?:s|ty)?\b/i,
  /\bw+[\W_]*h+[\W_]*o+[\W_]*r+[\W_]*e+(?:s)?\b/i,
  /\bb+[\W_]*o+[\W_]*l+[\W_]*l+[\W_]*o+[\W_]*c+[\W_]*k+(?:s)?\b/i,
  /\bw+[\W_]*a+[\W_]*n+[\W_]*k+(?:er|ers|ing|ed|s)?\b/i,
  /\bt+[\W_]*w+[\W_]*a+[\W_]*t+(?:s)?\b/i,
  /\bp+[\W_]*r+[\W_]*i+[\W_]*c+[\W_]*k+(?:s)?\b/i,
  /\ba+[\W_]*r+[\W_]*s+[\W_]*e+(?:hole|holes|s)?\b/i,
];

export function hasSwear(text: string) {
  const value = text
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/3/g, "e")
    .replace(/[!1|]/g, "i")
    .replace(/0/g, "o")
    .replace(/[5$]/g, "s")
    .replace(/7/g, "t");
  return PATTERNS.some((pattern) => pattern.test(value));
}

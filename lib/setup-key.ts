import { timingSafeEqual } from "crypto";

export function setupKeyOk(given: unknown) {
  const expected = Buffer.from(process.env.WWG_SETUP_KEY ?? "");
  const provided = Buffer.from(typeof given === "string" ? given.trim() : "");
  if (expected.length < 16 || expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

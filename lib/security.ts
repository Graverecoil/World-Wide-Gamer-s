import { timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/lib/supabase";

export const SESSION_MAX_AGE = 60 * 60 * 24 * 30 * 1000;

export function clientIp(request: Request) {
  const netlify = request.headers.get("x-nf-client-connection-ip");
  if (netlify) return netlify.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return "unknown";
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function rejectCrossOrigin(request: Request) {
  if (sameOrigin(request)) return null;
  return Response.json({ error: "That request was refused." }, { status: 403 });
}

export async function allowAttempt(bucket: string, maxHits: number, windowSeconds: number) {
  const { data, error } = await supabaseAdmin().rpc("rate_limit_hit", {
    bucket_key: bucket,
    max_hits: maxHits,
    window_seconds: windowSeconds,
  });
  if (error) throw new Error("Could not check the rate limit.");
  return data === true;
}

export function secretsMatch(given: string, expected: string) {
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

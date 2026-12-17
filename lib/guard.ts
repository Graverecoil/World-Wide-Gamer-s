import { prisma } from "@/lib/prisma";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LIMIT = 8;
const LOGIN_IP_LIMIT = 40;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const SIGNUP_IP_LIMIT = 8;
const SIGNUP_LIMIT = 80;
const MAIL_WINDOW_MS = 15 * 60 * 1000;
const FORGOT_LIMIT = 5;
const RESET_LIMIT = 10;

function isIp(value: string) {
  return /^[0-9a-f.:]+$/i.test(value) && value.length <= 64;
}

export function clientKey(request: Request) {
  const netlify = request.headers.get("x-nf-client-connection-ip")?.trim() ?? "";
  if (isIp(netlify)) return netlify.toLowerCase();
  const last = request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "";
  if (isIp(last)) return last.toLowerCase();
  return "local";
}

function pairKey(ip: string, name: string) {
  return `login:${ip}:${name}`;
}

async function over(key: string, limit: number, now = Date.now()) {
  const row = await prisma.authLimit.findUnique({ where: { key } });
  return !!row && Number(row.resetAt) > now && row.count >= limit;
}

async function bump(key: string, windowMs: number, now: number) {
  const resetAt = BigInt(now + windowMs);
  const row = await prisma.authLimit.findUnique({ where: { key } });
  if (!row || Number(row.resetAt) <= now) {
    await prisma.authLimit.upsert({
      where: { key },
      create: { key, count: 1, resetAt },
      update: { count: 1, resetAt },
    });
    return 1;
  }
  const next = await prisma.authLimit.update({ where: { key }, data: { count: { increment: 1 } } });
  return next.count;
}

export async function loginLimited(name: string, ip: string) {
  const key = name.trim().toLowerCase();
  const pair = key ? pairKey(ip, key) : "";
  const spray = `spray:${ip}`;
  if (await over(spray, LOGIN_IP_LIMIT)) return true;
  return pair ? over(pair, LOGIN_LIMIT) : false;
}

export async function noteLoginFailure(name: string, ip: string) {
  const key = name.trim().toLowerCase();
  const now = Date.now();
  const pair = key ? pairKey(ip, key) : "";
  if (pair) await bump(pair, LOGIN_WINDOW_MS, now);
  await bump(`spray:${ip}`, LOGIN_WINDOW_MS, now);
}

export async function noteLoginSuccess(name: string, ip: string) {
  const key = name.trim().toLowerCase();
  if (!key) return;
  await prisma.authLimit.deleteMany({ where: { key: pairKey(ip, key) } });
}

async function addressLimited(prefix: string, ip: string, limit: number, windowMs: number) {
  const key = `${prefix}:${ip}`;
  const now = Date.now();
  if (await over(key, limit, now)) return true;
  return (await bump(key, windowMs, now)) > limit;
}

export function forgotLimited(ip: string) {
  return addressLimited("forgot", ip, FORGOT_LIMIT, MAIL_WINDOW_MS);
}

export function resetLimited(ip: string) {
  return addressLimited("reset", ip, RESET_LIMIT, MAIL_WINDOW_MS);
}

export async function signupLimited(ip: string) {
  const now = Date.now();
  const key = `signup:${ip}`;
  if ((await over(key, SIGNUP_IP_LIMIT, now)) || (await over("signup:all", SIGNUP_LIMIT, now))) return true;
  const globalCount = await bump("signup:all", SIGNUP_WINDOW_MS, now);
  const ipCount = await bump(key, SIGNUP_WINDOW_MS, now);
  return ipCount > SIGNUP_IP_LIMIT || globalCount > SIGNUP_LIMIT;
}

function requestHost(request: Request) {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = request.headers.get("host")?.trim();
  return (forwarded || host || new URL(request.url).host).toLowerCase();
}

export function crossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site") return true;
  const origin = request.headers.get("origin");
  const method = request.method.toUpperCase();
  if (!origin) return method !== "GET" && method !== "HEAD";
  try {
    return new URL(origin).host.toLowerCase() !== requestHost(request);
  } catch {
    return true;
  }
}

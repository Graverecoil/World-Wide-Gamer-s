import fs from "fs";
import path from "path";
import { usesDatabase } from "@/lib/runtime-config";
import { withGuard, type GuardDoc } from "@/lib/store";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LIMIT = 8;
const LOGIN_IP_LIMIT = 40;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const SIGNUP_IP_LIMIT = 8;
const SIGNUP_LIMIT = 80;
const MAIL_WINDOW_MS = 15 * 60 * 1000;
const FORGOT_LIMIT = 5;
const RESET_LIMIT = 10;
const SETUP_LIMIT = 8;
const guardFile = path.join(process.cwd(), "data", "auth-guard.json");

type Bucket = { count: number; reset: number };

const loginFails = new Map<string, Bucket>();
const signupHits: Bucket = { count: 0, reset: 0 };
let loaded = false;

function fresh(bucket: Bucket | undefined, now: number) {
  return !bucket || bucket.reset <= now;
}

function ensure() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = JSON.parse(fs.readFileSync(guardFile, "utf8")) as { login?: [string, Bucket][]; signup?: Bucket };
    for (const [key, bucket] of raw.login ?? []) {
      if (bucket && bucket.reset > Date.now()) loginFails.set(key, bucket);
    }
    if (raw.signup && raw.signup.reset > Date.now()) {
      signupHits.count = raw.signup.count;
      signupHits.reset = raw.signup.reset;
    }
  } catch {
    // A missing guard file means no recent attempts.
  }
}

function save() {
  const dir = path.dirname(guardFile);
  fs.mkdirSync(dir, { recursive: true });
  const now = Date.now();
  const login = [...loginFails.entries()].filter(([, bucket]) => bucket.reset > now);
  const tmp = `${guardFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ login, signup: signupHits }));
  if (fs.existsSync(guardFile)) fs.rmSync(guardFile);
  try {
    fs.renameSync(tmp, guardFile);
  } catch {
    fs.copyFileSync(tmp, guardFile);
    fs.rmSync(tmp, { force: true });
  }
}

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

function over(doc: GuardDoc, key: string, limit: number, now = Date.now()) {
  const row = doc.login.find(([name]) => name === key);
  return !!row && row[1].reset > now && row[1].count >= limit;
}

function bump(doc: GuardDoc, key: string, windowMs: number, now: number) {
  doc.login = doc.login.filter(([, bucket]) => bucket.reset > now);
  const row = doc.login.find(([item]) => item === key);
  if (!row) {
    doc.login.push([key, { count: 1, reset: now + windowMs }]);
    if (doc.login.length > 500) doc.login = doc.login.slice(-500);
    return 1;
  }
  row[1].count += 1;
  return row[1].count;
}

function mapOver(key: string, limit: number, now = Date.now()) {
  const row = loginFails.get(key);
  return !!row && row.reset > now && row.count >= limit;
}

function mapBump(key: string, windowMs: number, now: number) {
  const row = loginFails.get(key);
  if (fresh(row, now)) loginFails.set(key, { count: 1, reset: now + windowMs });
  else row!.count += 1;
  if (loginFails.size > 500) {
    for (const [item, bucket] of loginFails) {
      if (bucket.reset <= now) loginFails.delete(item);
    }
  }
}

export async function loginLimited(name: string, ip: string) {
  const key = name.trim().toLowerCase();
  const pair = key ? pairKey(ip, key) : "";
  const spray = `spray:${ip}`;
  if (usesDatabase()) return withGuard((doc) => over(doc, spray, LOGIN_IP_LIMIT) || (pair ? over(doc, pair, LOGIN_LIMIT) : false));
  ensure();
  return mapOver(spray, LOGIN_IP_LIMIT) || (pair ? mapOver(pair, LOGIN_LIMIT) : false);
}

export async function noteLoginFailure(name: string, ip: string) {
  const key = name.trim().toLowerCase();
  const now = Date.now();
  const pair = key ? pairKey(ip, key) : "";
  const spray = `spray:${ip}`;
  if (usesDatabase()) {
    await withGuard((doc) => {
      if (pair) bump(doc, pair, LOGIN_WINDOW_MS, now);
      bump(doc, spray, LOGIN_WINDOW_MS, now);
    });
    return;
  }
  ensure();
  if (pair) mapBump(pair, LOGIN_WINDOW_MS, now);
  mapBump(spray, LOGIN_WINDOW_MS, now);
  save();
}

export async function noteLoginSuccess(name: string, ip: string) {
  const key = name.trim().toLowerCase();
  if (!key) return;
  const pair = pairKey(ip, key);
  if (usesDatabase()) {
    await withGuard((doc) => {
      doc.login = doc.login.filter(([item]) => item !== pair);
    });
    return;
  }
  ensure();
  if (!loginFails.has(pair)) return;
  loginFails.delete(pair);
  save();
}

async function addressLimited(prefix: string, ip: string, limit: number, windowMs: number) {
  const key = `${prefix}:${ip}`;
  const now = Date.now();
  if (usesDatabase()) {
    return withGuard((doc) => {
      if (over(doc, key, limit, now)) return true;
      return bump(doc, key, windowMs, now) > limit;
    });
  }
  ensure();
  if (mapOver(key, limit, now)) return true;
  mapBump(key, windowMs, now);
  save();
  const row = loginFails.get(key);
  return !!row && row.count > limit;
}

export function forgotLimited(ip: string) {
  return addressLimited("forgot", ip, FORGOT_LIMIT, MAIL_WINDOW_MS);
}

export function resetLimited(ip: string) {
  return addressLimited("reset", ip, RESET_LIMIT, MAIL_WINDOW_MS);
}

export function setupLimited(ip: string) {
  return addressLimited("setup", ip, SETUP_LIMIT, MAIL_WINDOW_MS);
}

export async function signupLimited(ip: string) {
  const now = Date.now();
  const key = `signup:${ip}`;
  if (usesDatabase()) {
    return withGuard((doc) => {
      if (over(doc, key, SIGNUP_IP_LIMIT, now) || (doc.signup.reset > now && doc.signup.count >= SIGNUP_LIMIT)) return true;
      if (doc.signup.reset <= now) doc.signup = { count: 1, reset: now + SIGNUP_WINDOW_MS };
      else doc.signup.count += 1;
      return bump(doc, key, SIGNUP_WINDOW_MS, now) > SIGNUP_IP_LIMIT || doc.signup.count > SIGNUP_LIMIT;
    });
  }
  ensure();
  if (mapOver(key, SIGNUP_IP_LIMIT, now) || (!fresh(signupHits, now) && signupHits.count >= SIGNUP_LIMIT)) return true;
  if (fresh(signupHits, now)) {
    signupHits.count = 1;
    signupHits.reset = now + SIGNUP_WINDOW_MS;
  } else signupHits.count += 1;
  mapBump(key, SIGNUP_WINDOW_MS, now);
  save();
  const row = loginFails.get(key);
  return (!!row && row.count > SIGNUP_IP_LIMIT) || signupHits.count > SIGNUP_LIMIT;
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

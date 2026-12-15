import fs from "fs";
import path from "path";
import { usesPostgres, withGuard, type GuardDoc } from "@/lib/sql-store";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LIMIT = 8;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const SIGNUP_LIMIT = 30;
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

function limited(doc: GuardDoc, key: string) {
  const row = doc.login.find(([name]) => name === key);
  return !!row && row[1].reset > Date.now() && row[1].count >= LOGIN_LIMIT;
}

export async function loginLimited(name: string) {
  const key = name.trim().toLowerCase();
  if (!key) return false;
  if (usesPostgres()) return withGuard((doc) => limited(doc, key));
  ensure();
  const row = loginFails.get(key);
  return !!row && row.reset > Date.now() && row.count >= LOGIN_LIMIT;
}

export async function noteLoginFailure(name: string) {
  const key = name.trim().toLowerCase();
  if (!key) return;
  const now = Date.now();
  if (usesPostgres()) {
    await withGuard((doc) => {
      const row = doc.login.find(([item]) => item === key);
      if (!row || row[1].reset <= now) {
        doc.login = doc.login.filter(([item]) => item !== key);
        doc.login.push([key, { count: 1, reset: now + LOGIN_WINDOW_MS }]);
      } else row[1].count += 1;
      doc.login = doc.login.filter(([, bucket]) => bucket.reset > now);
    });
    return;
  }
  ensure();
  const row = loginFails.get(key);
  if (fresh(row, now)) loginFails.set(key, { count: 1, reset: now + LOGIN_WINDOW_MS });
  else row!.count += 1;
  save();
}

export async function noteLoginSuccess(name: string) {
  const key = name.trim().toLowerCase();
  if (!key) return;
  if (usesPostgres()) {
    await withGuard((doc) => {
      doc.login = doc.login.filter(([item]) => item !== key);
    });
    return;
  }
  ensure();
  if (!loginFails.has(key)) return;
  loginFails.delete(key);
  save();
}

export async function signupLimited() {
  const now = Date.now();
  if (usesPostgres()) {
    return withGuard((doc) => {
      if (doc.signup.reset <= now) {
        doc.signup = { count: 1, reset: now + SIGNUP_WINDOW_MS };
        return false;
      }
      doc.signup.count += 1;
      return doc.signup.count > SIGNUP_LIMIT;
    });
  }
  ensure();
  if (fresh(signupHits, now)) {
    signupHits.count = 1;
    signupHits.reset = now + SIGNUP_WINDOW_MS;
    save();
    return false;
  }
  signupHits.count += 1;
  save();
  return signupHits.count > SIGNUP_LIMIT;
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
  if (!origin) return false;
  try {
    return new URL(origin).host.toLowerCase() !== requestHost(request);
  } catch {
    return true;
  }
}

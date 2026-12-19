import { timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readDb } from "@/lib/db";
import type { User } from "@/lib/types";

export const COOKIE = "wwg_session";
export const SESSION_MS = 60 * 60 * 24 * 30 * 1000;

const base = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
};

export function sessionLive(createdAt: number, now = Date.now()) {
  return typeof createdAt === "number" && createdAt > 0 && now >= createdAt - 60_000 && now - createdAt < SESSION_MS;
}

function sameToken(stored: string, token: string) {
  const left = Buffer.from(stored);
  const right = Buffer.from(token);
  if (left.length === 0 || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function sessionToken() {
  const jar = await cookies();
  return jar.get(COOKIE)?.value ?? "";
}

export function userForToken(db: { sessions: { token: string; userId: string; createdAt: number }[]; users: User[] }, token: string) {
  if (!token) return null;
  const session = db.sessions.find((item) => sameToken(item.token, token));
  if (!session || !sessionLive(session.createdAt)) return null;
  return db.users.find((item) => item.id === session.userId) ?? null;
}

export async function currentUser() {
  const token = await sessionToken();
  if (!token) return { token: null, user: null };
  const db = await readDb();
  const user = userForToken(db, token);
  if (!user) return { token: null, user: null };
  return { token, user };
}

export function withSession(body: unknown, token: string) {
  const response = NextResponse.json(body);
  response.cookies.set(COOKIE, token, { ...base, maxAge: 60 * 60 * 24 * 30 });
  return response;
}

export function clearSession() {
  return withoutSession({ ok: true });
}

export function withoutSession(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.cookies.set(COOKIE, "", { ...base, maxAge: 0 });
  return response;
}

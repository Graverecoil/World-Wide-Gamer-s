import { timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readDb } from "@/lib/db";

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

export async function currentUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value ?? null;
  if (!token) return { token: null, user: null };
  const db = await readDb();
  const session = db.sessions.find((item) => sameToken(item.token, token));
  if (!session || !sessionLive(session.createdAt)) return { token: null, user: null };
  const user = db.users.find((item) => item.id === session.userId) ?? null;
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

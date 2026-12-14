import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readDb } from "@/lib/db";

export const COOKIE = "wwg_session";

const base = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
};

export async function currentUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value ?? null;
  if (!token) return { token: null, user: null };
  const db = readDb();
  const session = db.sessions.find((item) => item.token === token);
  if (!session) return { token, user: null };
  const user = db.users.find((item) => item.id === session.userId) ?? null;
  return { token, user };
}

export function withSession(body: unknown, token: string) {
  const response = NextResponse.json(body);
  response.cookies.set(COOKIE, token, { ...base, maxAge: 60 * 60 * 24 * 30 });
  return response;
}

export function clearSession() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE, "", { ...base, maxAge: 0 });
  return response;
}

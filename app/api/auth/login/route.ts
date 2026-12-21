import { randomBytes } from "crypto";
import { DUMMY_HASH, serialize, updateDb, verifyPassword } from "@/lib/db";
import { clientKey, crossSite, loginLimited, noteLoginFailure, noteLoginSuccess } from "@/lib/guard";
import { touchPresence } from "@/lib/presence";
import { sessionLive, withSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  if (!body) return Response.json({ error: "Bad request." }, { status: 400 });
  const key = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const ip = clientKey(request);
  if (await loginLimited(key, ip)) return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });

  const result = await updateDb((db) => {
    const password = typeof body.password === "string" ? body.password : "";
    const user = db.users.find((item) => item.username.toLowerCase() === key || item.email === key);
    const valid = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid) return { error: "Those details do not match a member." };
    if (user.banned) return { error: "That account is banned." };

    db.sessions = db.sessions.filter((session) => sessionLive(session.createdAt));
    const mine = db.sessions.filter((session) => session.userId === user.id);
    if (mine.length >= 8) {
      const drop = new Set(mine.slice(0, mine.length - 7).map((session) => session.token));
      db.sessions = db.sessions.filter((session) => !drop.has(session.token));
    }
    const token = randomBytes(24).toString("hex");
    db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
    return { token, payload: serialize(db, user.id) };
  });

  if ("error" in result) {
    if (result.error === "Those details do not match a member.") await noteLoginFailure(key, ip);
    return Response.json({ error: result.error }, { status: 401 });
  }
  await noteLoginSuccess(key, ip);
  if (result.payload.user) {
    try {
      await touchPresence(result.payload.user.id);
    } catch {
      // A missed heartbeat must not block sign-in.
    }
  }
  return withSession(result.payload, result.token);
}

import { randomBytes } from "crypto";
import { DUMMY_HASH, serialize, updateDb, verifyPassword } from "@/lib/db";
import { allowAttempt, clientIp, rejectCrossOrigin } from "@/lib/security";
import { withSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const refused = rejectCrossOrigin(request);
  if (refused) return refused;
  const allowed = await allowAttempt(`login:${clientIp(request)}`, 10, 15 * 60);
  if (!allowed) return Response.json({ error: "Too many attempts. Wait a few minutes and try again." }, { status: 429 });

  const body = (await request.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  if (!body) return Response.json({ error: "Bad request." }, { status: 400 });

  const result = await updateDb((db) => {
    const key = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const user = db.users.find((item) => item.username.toLowerCase() === key || item.email === key);
    const valid = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !valid) return { error: "Those details do not match a member." };
    if (user.banned) return { error: "That account is banned." };

    const mine = db.sessions.filter((session) => session.userId === user.id);
    if (mine.length >= 8) {
      const drop = new Set(mine.slice(0, mine.length - 7).map((session) => session.token));
      db.sessions = db.sessions.filter((session) => !drop.has(session.token));
    }
    const token = randomBytes(24).toString("hex");
    db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
    return { token, payload: serialize(db, user.id) };
  });

  if ("error" in result) return Response.json({ error: result.error }, { status: 401 });
  return withSession(result.payload, result.token);
}

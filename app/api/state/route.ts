import { emptyState, readDb, serialize, updateDb } from "@/lib/db";
import { ensureLiveWatch } from "@/lib/live";
import { touchPresence } from "@/lib/presence";
import { sessionToken, userForToken, withoutSession } from "@/lib/session";
import type { User } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  await ensureLiveWatch();
  const token = await sessionToken();
  if (!token) return Response.json(emptyState());
  let db;
  try {
    db = await readDb();
  } catch {
    return Response.json({ error: "The forum is busy. Try again." }, { status: 503 });
  }
  const user = userForToken(db, token) as User | null;
  if (!user) return Response.json(emptyState());
  if (user.banned) {
    await updateDb((next) => {
      next.sessions = next.sessions.filter((session) => session.userId !== user.id);
      return { ok: true };
    });
    return withoutSession(emptyState());
  }
  const seenAt = Date.now();
  user.lastSeenAt = seenAt;
  try {
    await touchPresence(user.id, seenAt);
  } catch {
    // Presence is a light extra. A missed heartbeat must not sign the member out.
  }
  return Response.json(serialize(db, user.id));
}

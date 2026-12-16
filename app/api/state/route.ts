import { emptyState, readDb, serialize, updateDb } from "@/lib/db";
import { ensureLiveWatch } from "@/lib/live";
import { currentUser, withoutSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  await ensureLiveWatch();
  const { user } = await currentUser();
  if (!user) return Response.json(emptyState());
  if (user.banned) {
    await updateDb((db) => {
      db.sessions = db.sessions.filter((session) => session.userId !== user.id);
      return { ok: true };
    });
    return withoutSession(emptyState());
  }
  return Response.json(serialize(await readDb(), user.id));
}

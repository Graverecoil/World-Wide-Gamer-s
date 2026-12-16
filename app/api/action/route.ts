import { applyAction } from "@/lib/actions";
import { updateDb } from "@/lib/db";
import { allowAttempt, clientIp, rejectCrossOrigin } from "@/lib/security";
import { currentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const refused = rejectCrossOrigin(request);
  if (refused) return refused;
  const allowed = await allowAttempt(`action:${clientIp(request)}`, 90, 60);
  if (!allowed) return Response.json({ error: "Too many requests. Slow down and try again." }, { status: 429 });
  const { token, user } = await currentUser();
  if (!token || !user) return Response.json({ error: "Log in first." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { type?: unknown; payload?: unknown } | null;
  if (!body || typeof body.type !== "string") return Response.json({ error: "Bad request." }, { status: 400 });
  const payload =
    body.payload && typeof body.payload === "object" ? (body.payload as Record<string, unknown>) : {};

  const result = await updateDb((db) => {
    const session = db.sessions.find((item) => item.token === token);
    const member = session ? db.users.find((item) => item.id === session.userId) : undefined;
    if (!member) return { error: "Log in first.", status: 401 };
    if (member.banned) {
      db.sessions = db.sessions.filter((item) => item.userId !== member.id);
      return { error: "That account is banned.", status: 403 };
    }
    return applyAction(db, member, body.type as string, payload);
  });

  if ("error" in result) {
    return Response.json({ error: result.error }, { status: result.status ?? 400 });
  }
  return Response.json(result);
}

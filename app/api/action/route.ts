import { applyAction } from "@/lib/actions";
import { updateDb } from "@/lib/db";
import { crossSite } from "@/lib/guard";
import { currentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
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
    return applyAction(db, member, body.type as string, payload, token);
  });

  if ("error" in result) {
    return Response.json({ error: result.error }, { status: result.status ?? 400 });
  }
  return Response.json(result);
}

import { updateDb } from "@/lib/db";
import { crossSite } from "@/lib/guard";
import { clearSession, currentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
  const { token } = await currentUser();
  if (token) {
    await updateDb((db) => {
      db.sessions = db.sessions.filter((session) => session.token !== token);
      return { ok: true };
    });
  }
  return clearSession();
}

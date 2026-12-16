import { updateDb } from "@/lib/db";
import { rejectCrossOrigin } from "@/lib/security";
import { clearSession, currentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const refused = rejectCrossOrigin(request);
  if (refused) return refused;
  const { token } = await currentUser();
  if (token) {
    await updateDb((db) => {
      db.sessions = db.sessions.filter((session) => session.token !== token);
      return { ok: true };
    });
  }
  return clearSession();
}

import { createHash } from "crypto";
import { hashPassword, updateDb } from "@/lib/db";
import { clientKey, crossSite, resetLimited } from "@/lib/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { token?: unknown; password?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (await resetLimited(clientKey(request))) return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  if (!token) return Response.json({ error: "That reset link is not valid." }, { status: 400 });
  if (password.length < 8 || password.length > 72) return Response.json({ error: "Use a password of at least 8 characters." }, { status: 400 });

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const result = await updateDb((db) => {
    const user = db.users.find((item) => item.resetTokenHash === tokenHash && (item.resetExpires ?? 0) > Date.now());
    if (!user) return { error: "That reset link has expired. Ask for a new one." };
    user.passwordHash = hashPassword(password);
    user.resetTokenHash = "";
    user.resetExpires = 0;
    db.sessions = db.sessions.filter((session) => session.userId !== user.id);
    return { ok: true };
  });
  if ("error" in result) return Response.json({ error: result.error }, { status: 400 });
  return Response.json({ ok: true });
}

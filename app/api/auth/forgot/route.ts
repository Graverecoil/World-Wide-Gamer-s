import { createHash, randomBytes } from "crypto";
import { updateDb } from "@/lib/db";
import { clientKey, crossSite, forgotLimited } from "@/lib/guard";
import { mailConfigured, sendMail } from "@/lib/mail";
import { publicOrigin } from "@/lib/origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email) return Response.json({ error: "Enter the email on the account." }, { status: 400 });
  if (await forgotLimited(clientKey(request))) return Response.json({ ok: true });
  if (!mailConfigured()) return Response.json({ ok: true });

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const saved = await updateDb((db) => {
    const user = db.users.find((item) => item.email === email && !item.banned);
    if (!user) return { ok: true as const, skipWrite: true as const };
    user.resetTokenHash = tokenHash;
    user.resetExpires = Date.now() + 30 * 60 * 1000;
    return { ok: true as const, email: user.email };
  });

  if ("email" in saved && saved.email) {
    const origin = publicOrigin(request);
    if (!origin) {
      await updateDb((db) => {
        const user = db.users.find((item) => item.email === saved.email);
        if (!user || user.resetTokenHash !== tokenHash) return { ok: true, skipWrite: true as const };
        user.resetTokenHash = "";
        user.resetExpires = 0;
        return { ok: true };
      });
      return Response.json({ ok: true });
    }
    let sent = false;
    try {
      sent = await sendMail(
        saved.email,
        "Reset your World Wide Gamers password",
        `Open this link within 30 minutes to choose a new password:\n\n${origin}/reset?token=${token}\n\nIf you did not ask for this, ignore the email.`,
      );
    } catch {
      sent = false;
    }
    if (!sent) {
      await updateDb((db) => {
        const user = db.users.find((item) => item.email === saved.email);
        if (!user || user.resetTokenHash !== tokenHash) return { ok: true, skipWrite: true as const };
        user.resetTokenHash = "";
        user.resetExpires = 0;
        return { ok: true };
      });
    }
  }

  return Response.json({ ok: true });
}

import { randomBytes } from "crypto";
import { hashPassword, nid, readDb, serialize, updateDb } from "@/lib/db";
import { clientKey, crossSite, setupLimited } from "@/lib/guard";
import { setupKeyOk } from "@/lib/setup-key";
import { withSession } from "@/lib/session";
import type { User } from "@/lib/types";
import { EMAIL, USERNAME } from "@/lib/validate";
import { EMPTY_CHANNELS } from "@/lib/channels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ needed: (await readDb()).users.length === 0 });
}

export async function POST(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { username?: unknown; email?: unknown; password?: unknown; key?: unknown } | null;
  if (!body) return Response.json({ error: "Bad request." }, { status: 400 });
  if (process.env.NODE_ENV === "production") {
    if (await setupLimited(clientKey(request))) return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
    if (!setupKeyOk(body.key)) return Response.json({ error: "That setup key does not match." }, { status: 403 });
  }

  const result = await updateDb((db) => {
    if (db.users.length > 0) return { error: "Site setup is already finished.", status: 403 };
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!USERNAME.test(username)) return { error: "Usernames are 3–16 letters, numbers, or underscores." };
    if (!EMAIL.test(email)) return { error: "Enter a valid email." };
    if (password.length < 8 || password.length > 72) return { error: "Use a password of at least 8 characters." };

    const user: User = {
      id: nid("u"),
      username,
      email,
      passwordHash: hashPassword(password),
      role: "creator",
      rulesAcceptedAt: 0,
      streamer: false,
      recruiter: false,
      headAdmin: false,
      eventOrganiser: false,
      vip: false,
      points: 0,
      badges: [],
      nameColor: "",
      nameColor2: "",
      nameAnimate: false,
      title: "Site Creator",
      bio: "",
      joinedAt: Date.now(),
      chatDay: "",
      chatEarned: 0,
      liveDay: "",
      channels: { ...EMPTY_CHANNELS },
    };
    db.users.push(user);
    const token = randomBytes(24).toString("hex");
    db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
    return { token, payload: { ...serialize(db, user.id), flash: "You are the site creator. Choose the owner from Staff ops after members join." } };
  });

  if ("error" in result) return Response.json({ error: result.error }, { status: "status" in result && result.status ? result.status : 400 });
  return withSession(result.payload, result.token);
}

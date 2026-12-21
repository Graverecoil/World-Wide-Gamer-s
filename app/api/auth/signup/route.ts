import { randomBytes } from "crypto";
import { readChannels } from "@/lib/channels";
import { POINTS } from "@/lib/constants";
import { hashPassword, nid, serialize, updateDb } from "@/lib/db";
import { clientKey, crossSite, signupLimited } from "@/lib/guard";
import { touchPresence } from "@/lib/presence";
import { withSession } from "@/lib/session";
import type { User } from "@/lib/types";
import { EMAIL, USERNAME } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
  if (await signupLimited(clientKey(request))) return Response.json({ error: "Too many new accounts. Try again later." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
    email?: unknown;
    password?: unknown;
    channels?: unknown;
  } | null;
  if (!body) return Response.json({ error: "Bad request." }, { status: 400 });

  const result = await updateDb((db) => {
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!USERNAME.test(username)) return { error: "Usernames are 3–16 letters, numbers, or underscores." };
    if (!EMAIL.test(email)) return { error: "Enter a valid email." };
    if (password.length < 8 || password.length > 72) return { error: "Use a password of at least 8 characters." };
    const taken =
      db.users.some((user) => user.username.toLowerCase() === username.toLowerCase()) ||
      db.users.some((user) => user.email === email);
    if (taken) return { error: "That username or email is already registered." };
    const parsedChannels = readChannels(body.channels);
    if ("error" in parsedChannels) return { error: parsedChannels.error };

    const user: User = {
      id: nid("u"),
      username,
      email,
      passwordHash: hashPassword(password),
      role: "member",
      rulesAcceptedAt: 0,
      streamer: false,
      recruiter: false,
      headAdmin: false,
      eventOrganiser: false,
      vip: false,
      points: POINTS.signup,
      badges: [],
      nameColor: "",
      nameColor2: "",
      nameAnimate: false,
      title: "",
      bio: "",
      joinedAt: Date.now(),
      chatDay: "",
      chatEarned: 0,
      liveDay: "",
      channels: parsedChannels.channels,
    };
    db.users.push(user);
    const token = randomBytes(24).toString("hex");
    db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
    return {
      token,
      payload: { ...serialize(db, user.id), flash: "Welcome to the family." },
    };
  });

  if ("error" in result) return Response.json({ error: result.error }, { status: 400 });
  if (result.payload.user) {
    try {
      await touchPresence(result.payload.user.id);
    } catch {
      // A missed heartbeat must not block signup.
    }
  }
  return withSession(result.payload, result.token);
}

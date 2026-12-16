import { readDb, updateDb } from "@/lib/db";
import { rejectCrossOrigin } from "@/lib/security";
import { currentUser } from "@/lib/session";
import { beatVoice, joinVoice, leaveVoice, renameVoice, signalVoice, voiceDirty, voiceView } from "@/lib/voice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(result: { error?: string; status?: number } | object) {
  if ("error" in result && result.error) {
    const status = "status" in result && typeof result.status === "number" ? result.status : 400;
    return Response.json({ error: result.error }, { status });
  }
  return Response.json(result);
}

export async function GET(request: Request) {
  const { token, user } = await currentUser();
  if (!token || !user) return Response.json({ error: "Log in first." }, { status: 401 });
  const take = new URL(request.url).searchParams.get("take") === "1";
  if (!take) {
    const db = await readDb();
    const session = db.sessions.find((item) => item.token === token);
    const member = session ? db.users.find((item) => item.id === session.userId) : undefined;
    if (!member) return Response.json({ error: "Log in first." }, { status: 401 });
    if (!member.rulesAcceptedAt) return Response.json({ error: "Read the rules and agree before you use the forum." }, { status: 403 });
    if (!voiceDirty(db)) return Response.json(voiceView(db, member, false));
  }
  const result = await updateDb((db) => {
    const session = db.sessions.find((item) => item.token === token);
    const member = session ? db.users.find((item) => item.id === session.userId) : undefined;
    if (!member) return { error: "Log in first.", status: 401 };
    if (!member.rulesAcceptedAt) return { error: "Read the rules and agree before you use the forum.", status: 403 };
    return voiceView(db, member, take);
  });
  return reply(result);
}

export async function POST(request: Request) {
  const refused = rejectCrossOrigin(request);
  if (refused) return refused;
  const { token, user } = await currentUser();
  if (!token || !user) return Response.json({ error: "Log in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    op?: unknown;
    room?: unknown;
    muted?: unknown;
    toId?: unknown;
    data?: unknown;
    name?: unknown;
  } | null;
  if (!body || typeof body.op !== "string") return Response.json({ error: "Bad request." }, { status: 400 });

  const result = await updateDb((db) => {
    const session = db.sessions.find((item) => item.token === token);
    const member = session ? db.users.find((item) => item.id === session.userId) : undefined;
    if (!member) return { error: "Log in first.", status: 401 };
    if (!member.rulesAcceptedAt) return { error: "Read the rules and agree before you use the forum.", status: 403 };
    if (body.op === "join") return joinVoice(db, member, typeof body.room === "string" ? body.room : "", Boolean(body.muted));
    if (body.op === "rename") return renameVoice(db, member, typeof body.room === "string" ? body.room : "", typeof body.name === "string" ? body.name : "");
    if (body.op === "leave") return leaveVoice(db, member);
    if (body.op === "beat") return beatVoice(db, member, Boolean(body.muted));
    if (body.op === "signal") return signalVoice(db, member, typeof body.toId === "string" ? body.toId : "", body.data);
    return { error: "Unknown voice action." };
  });
  return reply(result);
}

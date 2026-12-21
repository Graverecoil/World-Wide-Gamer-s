import { roomBySlug } from "@/lib/constants";
import { updateDb } from "@/lib/db";
import { applyAction } from "@/lib/actions";
import { prisma } from "@/lib/prisma";
import { sessionLive, sessionToken } from "@/lib/session";
import { canStaffChat, hasFullAccess } from "@/lib/types";
import { clean } from "@/lib/validate";
import { crossSite } from "@/lib/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function memberFromCookie() {
  const token = await sessionToken();
  if (!token) return null;
  const session = await prisma.session.findUnique({ where: { token } });
  if (!session || !sessionLive(Number(session.createdAt))) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      role: true,
      streamer: true,
      recruiter: true,
      headAdmin: true,
      eventOrganiser: true,
      banned: true,
      rulesAcceptedAt: true,
      points: true,
      chatDay: true,
      chatEarned: true,
    },
  });
  if (!user || user.banned || Number(user.rulesAcceptedAt) <= 0) return null;
  return user;
}

function canRead(user: { role: string; recruiter: boolean; headAdmin: boolean; eventOrganiser: boolean }, room: { staffOnly?: boolean; ownersOnly?: boolean }) {
  if (room.ownersOnly && !hasFullAccess(user.role)) return false;
  if (room.staffOnly && !canStaffChat(user)) return false;
  return true;
}

function canPost(user: { role: string; streamer: boolean; recruiter: boolean; headAdmin: boolean; eventOrganiser: boolean }, room: { slug: string; staffOnly?: boolean; ownersOnly?: boolean }) {
  if (!canRead(user, room)) return false;
  if (room.slug === "streamers" && !user.streamer && !hasFullAccess(user.role)) return false;
  return true;
}

function publicMessage(row: { id: string; room: string; authorId: string; body: string; createdAt: bigint }) {
  return { id: row.id, room: row.room, authorId: row.authorId, body: row.body, createdAt: Number(row.createdAt) };
}

export async function GET(request: Request) {
  const user = await memberFromCookie();
  if (!user) return Response.json({ error: "Log in first." }, { status: 401 });
  const slug = clean(new URL(request.url).searchParams.get("room"), 40);
  const room = roomBySlug(slug);
  if (!room) return Response.json({ error: "That room does not exist." }, { status: 404 });
  if (!canRead(user, room)) return Response.json({ error: "You cannot read that room." }, { status: 403 });
  const rows = await prisma.chatMessage.findMany({
    where: { room: room.slug },
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  const pings = await prisma.mentionPing.findMany({
    where: { userId: user.id, seenAt: BigInt(0) },
    orderBy: { createdAt: "asc" },
    take: 12,
  });
  return Response.json({
    messages: rows.reverse().map(publicMessage),
    pings: pings.map((ping) => ({
      id: ping.id,
      userId: ping.userId,
      fromId: ping.fromId,
      fromName: ping.fromName,
      text: ping.text,
      href: ping.href,
      createdAt: Number(ping.createdAt),
      seenAt: Number(ping.seenAt),
    })),
  });
}

export async function POST(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
  const token = await sessionToken();
  const user = await memberFromCookie();
  if (!token || !user) return Response.json({ error: "Log in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { room?: unknown; body?: unknown } | null;
  if (!body) return Response.json({ error: "Bad request." }, { status: 400 });
  const room = roomBySlug(clean(body.room, 40));
  if (!room) return Response.json({ error: "That room does not exist." }, { status: 404 });
  if (!canPost(user, room)) return Response.json({ error: "You cannot post in that room." }, { status: 403 });

  const result = await updateDb((db) => {
    const session = db.sessions.find((item) => item.token === token);
    const member = session ? db.users.find((item) => item.id === session.userId) : undefined;
    if (!member) return { error: "Log in first.", status: 401 };
    if (member.banned) return { error: "That account is banned.", status: 403 };
    const acted = applyAction(db, member, "sendMessage", { room: room.slug, body: body.body }, token);
    if ("error" in acted) return acted;
    const message = [...db.messages].reverse().find((item) => item.authorId === member.id && item.room === room.slug);
    return { message, points: member.points, flash: acted.flash };
  });

  if ("error" in result) return Response.json({ error: result.error }, { status: result.status ?? 400 });
  if (!result.message) return Response.json({ error: "Could not send." }, { status: 500 });
  return Response.json(result);
}

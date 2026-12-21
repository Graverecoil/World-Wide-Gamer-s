import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  Appreciation,
  CatalogEdit,
  Artwork,
  ChatMessage,
  Clip,
  Creator,
  CustomBoard,
  DB,
  LivePing,
  MemberRequest,
  Session,
  SupportNote,
  Thread,
  Ticket,
  User,
  VoiceSeat,
  VoiceSignal,
  Warning,
  MentionPing,
} from "@/lib/types";

type Tx = Prisma.TransactionClient;

function n(value: bigint | number) {
  return typeof value === "bigint" ? Number(value) : value;
}

function pack(value: unknown) {
  return JSON.stringify(value, (_, item) => (typeof item === "bigint" ? item.toString() : item));
}

function stamp(value: number | undefined) {
  return BigInt(value ?? 0);
}

function explain(error: unknown): never {
  const code = error && typeof error === "object" && "code" in error ? String((error as { code: unknown }).code) : "";
  if (code === "P2021" || code === "P2022") {
    throw new Error("The database tables are missing. Run npm run db:push, then restart.");
  }
  throw error;
}

function empty(): DB {
  return {
    version: 1,
    users: [],
    sessions: [],
    threads: [],
    messages: [],
    artworks: [],
    clips: [],
    appreciations: [],
    supports: [],
    creators: [],
    livePings: [],
    voice: [],
    voiceSignals: [],
    voiceNames: {},
    memberRequests: [],
    warnings: [],
    pings: [],
    tickets: [],
    customBoards: [],
    catalogEdits: [],
    liveCheckedAt: 0,
  };
}

export async function loadForum(tx: Tx): Promise<{ db: DB; marker: string }> {
  const meta = await tx.siteMeta.findUnique({ where: { id: 1 } });
  const users = await tx.user.findMany();
  const sessions = await tx.session.findMany();
  const threads = await tx.thread.findMany({ orderBy: { createdAt: "asc" } });
  const replies = await tx.reply.findMany({ orderBy: { createdAt: "asc" } });
  const messages = await tx.chatMessage.findMany({ orderBy: { createdAt: "asc" } });
  const artworks = await tx.artwork.findMany({ orderBy: { createdAt: "asc" } });
  const artworkLikes = await tx.artworkLike.findMany();
  const clips = await tx.clip.findMany({ orderBy: { createdAt: "asc" } });
  const clipLikes = await tx.clipLike.findMany();
  const appreciations = await tx.appreciation.findMany({ orderBy: { createdAt: "asc" } });
  const supports = await tx.supportNote.findMany({ orderBy: { createdAt: "asc" } });
  const creators = await tx.creator.findMany();
  const creatorSupports = await tx.creatorSupport.findMany();
  const livePings = await tx.livePing.findMany({ orderBy: { createdAt: "asc" } });
  const voice = await tx.voiceSeat.findMany();
  const voiceSignals = await tx.voiceSignal.findMany({ orderBy: { createdAt: "asc" } });
  const voiceNames = await tx.voiceRoomName.findMany();
  const memberRequests = await tx.memberRequest.findMany({ orderBy: { createdAt: "asc" } });
  const warnings = await tx.warning.findMany({ orderBy: { createdAt: "asc" } });
  const pings = await tx.mentionPing.findMany({ orderBy: { createdAt: "asc" } });
  const tickets = await tx.ticket.findMany({ orderBy: { createdAt: "asc" } });
  const ticketReplies = await tx.ticketReply.findMany({ orderBy: { createdAt: "asc" } });
  const customBoards = await tx.customBoard.findMany({ orderBy: { createdAt: "asc" } });
  const catalogEdits = await tx.catalogEdit.findMany();

  const repliesByThread = new Map<string, Thread["replies"]>();
  for (const reply of replies) {
    const list = repliesByThread.get(reply.threadId) ?? [];
    list.push({ id: reply.id, authorId: reply.authorId, body: reply.body, createdAt: n(reply.createdAt) });
    repliesByThread.set(reply.threadId, list);
  }
  const likesByArt = group(artworkLikes.map((like) => [like.artworkId, like.userId]));
  const likesByClip = group(clipLikes.map((like) => [like.clipId, like.userId]));
  const supportByCreator = group(creatorSupports.map((row) => [row.creatorId, row.userId]));
  const repliesByTicket = new Map<string, Ticket["replies"]>();
  for (const reply of ticketReplies) {
    const list = repliesByTicket.get(reply.ticketId) ?? [];
    list.push({ id: reply.id, authorId: reply.authorId, body: reply.body, createdAt: n(reply.createdAt) });
    repliesByTicket.set(reply.ticketId, list);
  }
  const names: Record<string, string> = {};
  for (const room of voiceNames) names[room.slug] = room.name;

  const db = empty();
  db.liveCheckedAt = meta ? n(meta.liveCheckedAt) : 0;
  db.users = users.map((user) => ({
    id: user.id,
    username: user.username,
    email: user.email,
    passwordHash: user.passwordHash,
    role: user.role as User["role"],
    streamer: user.streamer,
    recruiter: user.recruiter,
    headAdmin: user.headAdmin,
    eventOrganiser: user.eventOrganiser,
    vip: user.vip,
    points: user.points,
    badges: user.badges,
    nameColor: user.nameColor,
    nameColor2: user.nameColor2,
    nameAnimate: user.nameAnimate,
    title: user.title,
    bio: user.bio,
    joinedAt: n(user.joinedAt),
    chatDay: user.chatDay,
    chatEarned: user.chatEarned,
    liveDay: user.liveDay,
    channels: { twitch: user.twitch, kick: user.kick, youtube: user.youtube, tiktok: user.tiktok },
    banned: user.banned,
    rulesAcceptedAt: n(user.rulesAcceptedAt),
    resetTokenHash: user.resetTokenHash,
    resetExpires: n(user.resetExpires),
    lastSeenAt: n(user.lastSeenAt),
  }));
  db.sessions = sessions.map((session) => ({ token: session.token, userId: session.userId, createdAt: n(session.createdAt) }));
  db.threads = threads.map((thread) => ({
    id: thread.id,
    board: thread.board,
    title: thread.title,
    body: thread.body,
    authorId: thread.authorId,
    createdAt: n(thread.createdAt),
    pinned: thread.pinned,
    approved: thread.approved,
    replies: repliesByThread.get(thread.id) ?? [],
  }));
  db.messages = messages.map((message) => ({
    id: message.id,
    room: message.room,
    authorId: message.authorId,
    body: message.body,
    createdAt: n(message.createdAt),
  }));
  db.artworks = artworks.map((artwork) => ({
    id: artwork.id,
    authorId: artwork.authorId,
    title: artwork.title,
    caption: artwork.caption,
    image: artwork.image,
    createdAt: n(artwork.createdAt),
    likes: likesByArt.get(artwork.id) ?? [],
  }));
  db.clips = clips.map((clip) => ({
    id: clip.id,
    authorId: clip.authorId,
    title: clip.title,
    game: clip.game,
    url: clip.url,
    caption: clip.caption,
    createdAt: n(clip.createdAt),
    likes: likesByClip.get(clip.id) ?? [],
  }));
  db.appreciations = appreciations.map((note) => ({
    id: note.id,
    fromId: note.fromId,
    toId: note.toId,
    toName: note.toName,
    message: note.message,
    createdAt: n(note.createdAt),
  }));
  db.supports = supports.map((note) => ({
    id: note.id,
    fromId: note.fromId,
    creatorId: note.creatorId,
    message: note.message,
    createdAt: n(note.createdAt),
  }));
  db.creators = creators.map((creator) => ({
    id: creator.id,
    name: creator.name,
    platform: creator.platform,
    handle: creator.handle,
    focus: creator.focus,
    blurb: creator.blurb,
    schedule: creator.schedule,
    link: creator.link,
    official: creator.official,
    supportedBy: supportByCreator.get(creator.id) ?? [],
    nominatedBy: creator.nominatedBy || null,
    userId: creator.userId || null,
  }));
  db.livePings = livePings.map((ping) => ({
    id: ping.id,
    userId: ping.userId,
    title: ping.title,
    url: ping.url,
    createdAt: n(ping.createdAt),
    auto: ping.auto,
    platform: (ping.platform || undefined) as LivePing["platform"],
  }));
  db.voice = voice.map((seat) => ({ userId: seat.userId, room: seat.room, muted: seat.muted, seenAt: n(seat.seenAt) }));
  db.voiceSignals = voiceSignals.map((signal) => ({
    id: signal.id,
    room: signal.room,
    fromId: signal.fromId,
    toId: signal.toId,
    data: signal.data,
    createdAt: n(signal.createdAt),
  }));
  db.voiceNames = names;
  db.memberRequests = memberRequests.map((request) => ({
    id: request.id,
    kind: request.kind === "remove" ? "remove" : "ban",
    targetId: request.targetId,
    fromId: request.fromId,
    reason: request.reason,
    createdAt: n(request.createdAt),
  }));
  db.warnings = warnings.map((warning) => ({
    id: warning.id,
    userId: warning.userId,
    reason: warning.reason,
    fromId: warning.fromId,
    createdAt: n(warning.createdAt),
    seenAt: n(warning.seenAt),
  }));
  db.pings = pings.map((ping) => ({
    id: ping.id,
    userId: ping.userId,
    fromId: ping.fromId,
    fromName: ping.fromName,
    text: ping.text,
    href: ping.href,
    createdAt: n(ping.createdAt),
    seenAt: n(ping.seenAt),
  }));
  db.tickets = tickets.map((ticket) => ({
    id: ticket.id,
    authorId: ticket.authorId,
    subject: ticket.subject,
    body: ticket.body,
    status: ticket.status === "closed" ? "closed" : "open",
    createdAt: n(ticket.createdAt),
    replies: repliesByTicket.get(ticket.id) ?? [],
  }));
  db.customBoards = customBoards.map((board) => ({
    slug: board.slug,
    name: board.name,
    short: board.short,
    blurb: board.blurb,
    tone: board.tone as CustomBoard["tone"],
    place: board.place === "floor" ? "floor" : "board",
    createdAt: n(board.createdAt),
  }));
  db.catalogEdits = catalogEdits.map((edit) => ({ key: edit.key, name: edit.name, hidden: edit.hidden }));
  return { db, marker: meta?.recoveryMarker ?? "" };
}

function group(pairs: [string, string][]) {
  const map = new Map<string, string[]>();
  for (const [key, value] of pairs) {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
  }
  return map;
}

function userRow(user: User) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    passwordHash: user.passwordHash,
    role: user.role,
    streamer: user.streamer === true,
    recruiter: user.recruiter === true,
    headAdmin: user.headAdmin === true,
    eventOrganiser: user.eventOrganiser === true,
    vip: user.vip === true,
    points: user.points ?? 0,
    badges: user.badges ?? [],
    nameColor: user.nameColor ?? "",
    nameColor2: user.nameColor2 ?? "",
    nameAnimate: user.nameAnimate === true,
    title: user.title ?? "",
    bio: user.bio ?? "",
    joinedAt: stamp(user.joinedAt),
    chatDay: user.chatDay ?? "",
    chatEarned: user.chatEarned ?? 0,
    liveDay: user.liveDay ?? "",
    twitch: user.channels?.twitch ?? "",
    kick: user.channels?.kick ?? "",
    youtube: user.channels?.youtube ?? "",
    tiktok: user.channels?.tiktok ?? "",
    banned: user.banned === true,
    rulesAcceptedAt: stamp(user.rulesAcceptedAt),
    resetTokenHash: user.resetTokenHash ?? "",
    resetExpires: stamp(user.resetExpires),
  };
}

async function syncRows<T>(before: T[], after: T[], idOf: (row: T) => string, upsert: (row: T) => Promise<unknown>, remove: (ids: string[]) => Promise<unknown>) {
  const previous = new Map(before.map((row) => [idOf(row), pack(row)]));
  const keep = new Set<string>();
  for (const row of after) {
    const id = idOf(row);
    keep.add(id);
    if (previous.get(id) !== pack(row)) await upsert(row);
  }
  const drop = before.map(idOf).filter((id) => !keep.has(id));
  if (drop.length) await remove(drop);
}

async function replacePairs(
  before: { left: string; right: string }[],
  after: { left: string; right: string }[],
  clear: () => Promise<unknown>,
  create: (rows: { left: string; right: string }[]) => Promise<unknown>,
) {
  const pack = (rows: { left: string; right: string }[]) =>
    JSON.stringify([...rows].sort((a, b) => `${a.left}:${a.right}`.localeCompare(`${b.left}:${b.right}`)));
  if (pack(before) === pack(after)) return;
  await clear();
  if (after.length) await create(after);
}

export async function saveForum(tx: Tx, before: DB, after: DB, beforeMarker: string, marker: string) {
  if ((before.liveCheckedAt ?? 0) !== (after.liveCheckedAt ?? 0) || beforeMarker !== marker) {
    await tx.siteMeta.upsert({
      where: { id: 1 },
      create: { id: 1, liveCheckedAt: stamp(after.liveCheckedAt), recoveryMarker: marker },
      update: { liveCheckedAt: stamp(after.liveCheckedAt), recoveryMarker: marker },
    });
  }

  await syncRows(
    before.users.map(userRow),
    after.users.map(userRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.user.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.user.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.sessions.map(sessionRow),
    after.sessions.map(sessionRow),
    (row) => row.token,
    (row) => {
      const { token, ...data } = row;
      return tx.session.upsert({ where: { token }, create: row, update: data });
    },
    (ids) => tx.session.deleteMany({ where: { token: { in: ids } } }),
  );

  await syncRows(
    before.threads.map(threadRow),
    after.threads.map(threadRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.thread.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.thread.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    flatReplies(before),
    flatReplies(after),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.reply.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.reply.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.messages.map(messageRow),
    after.messages.map(messageRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.chatMessage.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.chatMessage.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.artworks.map(artworkRow),
    after.artworks.map(artworkRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.artwork.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.artwork.deleteMany({ where: { id: { in: ids } } }),
  );
  await replacePairs(
    pairRows(before.artworks.map((item) => [item.id, item.likes])),
    pairRows(after.artworks.map((item) => [item.id, item.likes])),
    () => tx.artworkLike.deleteMany(),
    (rows) => tx.artworkLike.createMany({ data: rows.map((row) => ({ artworkId: row.left, userId: row.right })) }),
  );

  await syncRows(
    before.clips.map(clipRow),
    after.clips.map(clipRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.clip.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.clip.deleteMany({ where: { id: { in: ids } } }),
  );
  await replacePairs(
    pairRows(before.clips.map((item) => [item.id, item.likes])),
    pairRows(after.clips.map((item) => [item.id, item.likes])),
    () => tx.clipLike.deleteMany(),
    (rows) => tx.clipLike.createMany({ data: rows.map((row) => ({ clipId: row.left, userId: row.right })) }),
  );

  await syncRows(
    before.appreciations.map(appreciationRow),
    after.appreciations.map(appreciationRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.appreciation.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.appreciation.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.supports.map(supportRow),
    after.supports.map(supportRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.supportNote.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.supportNote.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.creators.map(creatorRow),
    after.creators.map(creatorRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.creator.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.creator.deleteMany({ where: { id: { in: ids } } }),
  );
  await replacePairs(
    pairRows(before.creators.map((item) => [item.id, item.supportedBy])),
    pairRows(after.creators.map((item) => [item.id, item.supportedBy])),
    () => tx.creatorSupport.deleteMany(),
    (rows) => tx.creatorSupport.createMany({ data: rows.map((row) => ({ creatorId: row.left, userId: row.right })) }),
  );

  await syncRows(
    before.livePings.map(liveRow),
    after.livePings.map(liveRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.livePing.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.livePing.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.voice.map(seatRow),
    after.voice.map(seatRow),
    (row) => row.userId,
    (row) => {
      const { userId, ...data } = row;
      return tx.voiceSeat.upsert({ where: { userId }, create: row, update: data });
    },
    (ids) => tx.voiceSeat.deleteMany({ where: { userId: { in: ids } } }),
  );

  await syncRows(
    before.voiceSignals.map(signalRow),
    after.voiceSignals.map(signalRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.voiceSignal.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.voiceSignal.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    nameRows(before.voiceNames),
    nameRows(after.voiceNames),
    (row) => row.slug,
    (row) => {
      const { slug, ...data } = row;
      return tx.voiceRoomName.upsert({ where: { slug }, create: row, update: data });
    },
    (ids) => tx.voiceRoomName.deleteMany({ where: { slug: { in: ids } } }),
  );

  await syncRows(
    before.memberRequests.map(requestRow),
    after.memberRequests.map(requestRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.memberRequest.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.memberRequest.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.warnings.map(warningRow),
    after.warnings.map(warningRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.warning.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.warning.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    (before.pings ?? []).map(pingRow),
    (after.pings ?? []).map(pingRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.mentionPing.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.mentionPing.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.tickets.map(ticketRow),
    after.tickets.map(ticketRow),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.ticket.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.ticket.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    flatTicketReplies(before),
    flatTicketReplies(after),
    (row) => row.id,
    (row) => {
      const { id, ...data } = row;
      return tx.ticketReply.upsert({ where: { id }, create: row, update: data });
    },
    (ids) => tx.ticketReply.deleteMany({ where: { id: { in: ids } } }),
  );

  await syncRows(
    before.customBoards.map(boardRow),
    after.customBoards.map(boardRow),
    (row) => row.slug,
    (row) => {
      const { slug, ...data } = row;
      return tx.customBoard.upsert({ where: { slug }, create: row, update: data });
    },
    (ids) => tx.customBoard.deleteMany({ where: { slug: { in: ids } } }),
  );

  await syncRows(
    before.catalogEdits.map(catalogRow),
    after.catalogEdits.map(catalogRow),
    (row) => row.key,
    (row) => {
      const { key, ...data } = row;
      return tx.catalogEdit.upsert({ where: { key }, create: row, update: data });
    },
    (ids) => tx.catalogEdit.deleteMany({ where: { key: { in: ids } } }),
  );
}

function pairRows(groups: [string, string[]][]) {
  return groups.flatMap(([left, rights]) => rights.map((right) => ({ left, right })));
}

function sessionRow(session: Session) {
  return { token: session.token, userId: session.userId, createdAt: stamp(session.createdAt) };
}

function threadRow(thread: Thread) {
  return {
    id: thread.id,
    board: thread.board,
    title: thread.title,
    body: thread.body,
    authorId: thread.authorId,
    createdAt: stamp(thread.createdAt),
    pinned: thread.pinned === true,
    approved: thread.approved !== false,
  };
}

function flatReplies(db: DB) {
  return db.threads.flatMap((thread) =>
    thread.replies.map((reply) => ({
      id: reply.id,
      threadId: thread.id,
      authorId: reply.authorId,
      body: reply.body,
      createdAt: stamp(reply.createdAt),
    })),
  );
}

function messageRow(message: ChatMessage) {
  return { id: message.id, room: message.room, authorId: message.authorId, body: message.body, createdAt: stamp(message.createdAt) };
}

function artworkRow(artwork: Artwork) {
  return {
    id: artwork.id,
    authorId: artwork.authorId,
    title: artwork.title,
    caption: artwork.caption,
    image: artwork.image,
    createdAt: stamp(artwork.createdAt),
  };
}

function clipRow(clip: Clip) {
  return {
    id: clip.id,
    authorId: clip.authorId,
    title: clip.title,
    game: clip.game,
    url: clip.url,
    caption: clip.caption,
    createdAt: stamp(clip.createdAt),
  };
}

function appreciationRow(note: Appreciation) {
  return {
    id: note.id,
    fromId: note.fromId,
    toId: note.toId ?? "",
    toName: note.toName,
    message: note.message,
    createdAt: stamp(note.createdAt),
  };
}

function supportRow(note: SupportNote) {
  return { id: note.id, fromId: note.fromId, creatorId: note.creatorId, message: note.message, createdAt: stamp(note.createdAt) };
}

function creatorRow(creator: Creator) {
  return {
    id: creator.id,
    name: creator.name,
    platform: creator.platform,
    handle: creator.handle,
    focus: creator.focus,
    blurb: creator.blurb,
    schedule: creator.schedule,
    link: creator.link,
    official: creator.official === true,
    nominatedBy: creator.nominatedBy ?? "",
    userId: creator.userId ?? "",
  };
}

function liveRow(ping: LivePing) {
  return {
    id: ping.id,
    userId: ping.userId,
    title: ping.title,
    url: ping.url,
    createdAt: stamp(ping.createdAt),
    auto: ping.auto === true,
    platform: ping.platform ?? "",
  };
}

function seatRow(seat: VoiceSeat) {
  return { userId: seat.userId, room: seat.room, muted: seat.muted === true, seenAt: stamp(seat.seenAt) };
}

function signalRow(signal: VoiceSignal) {
  return {
    id: signal.id,
    room: signal.room,
    fromId: signal.fromId,
    toId: signal.toId,
    data: signal.data,
    createdAt: stamp(signal.createdAt),
  };
}

function nameRows(names: Record<string, string> | undefined) {
  return Object.entries(names ?? {}).map(([slug, name]) => ({ slug, name }));
}

function requestRow(request: MemberRequest) {
  return {
    id: request.id,
    kind: request.kind,
    targetId: request.targetId,
    fromId: request.fromId,
    reason: request.reason,
    createdAt: stamp(request.createdAt),
  };
}

function warningRow(warning: Warning) {
  return {
    id: warning.id,
    userId: warning.userId,
    reason: warning.reason,
    fromId: warning.fromId,
    createdAt: stamp(warning.createdAt),
    seenAt: stamp(warning.seenAt),
  };
}

function pingRow(ping: MentionPing) {
  return {
    id: ping.id,
    userId: ping.userId,
    fromId: ping.fromId,
    fromName: ping.fromName,
    text: ping.text,
    href: ping.href,
    createdAt: stamp(ping.createdAt),
    seenAt: stamp(ping.seenAt),
  };
}

function ticketRow(ticket: Ticket) {
  return {
    id: ticket.id,
    authorId: ticket.authorId,
    subject: ticket.subject,
    body: ticket.body,
    status: ticket.status,
    createdAt: stamp(ticket.createdAt),
  };
}

function flatTicketReplies(db: DB) {
  return db.tickets.flatMap((ticket) =>
    ticket.replies.map((reply) => ({
      id: reply.id,
      ticketId: ticket.id,
      authorId: reply.authorId,
      body: reply.body,
      createdAt: stamp(reply.createdAt),
    })),
  );
}

function catalogRow(edit: CatalogEdit) {
  return { key: edit.key, name: edit.name, hidden: edit.hidden === true };
}

function boardRow(board: CustomBoard) {
  return {
    slug: board.slug,
    name: board.name,
    short: board.short,
    blurb: board.blurb,
    tone: board.tone,
    place: board.place,
    createdAt: stamp(board.createdAt),
  };
}

export async function withForum<T>(
  fn: (state: { db: DB; marker: string }) => { result: T; write: boolean; db: DB; before: DB; marker: string },
  options?: { lock?: boolean },
): Promise<T> {
  const lock = options?.lock !== false;
  try {
    return await prisma.$transaction(
      async (tx) => {
        const meta = await tx.siteMeta.findUnique({ where: { id: 1 } });
        if (!meta) {
          try {
            await tx.siteMeta.create({ data: { id: 1, liveCheckedAt: 0, recoveryMarker: "" } });
          } catch (error) {
            const code = error && typeof error === "object" && "code" in error ? String((error as { code: unknown }).code) : "";
            if (code !== "P2002") throw error;
          }
        }
        if (lock) await tx.$queryRaw`SELECT id FROM site_meta WHERE id = 1 FOR UPDATE`;
        const loaded = await loadForum(tx);
        const outcome = fn(loaded);
        if (outcome.write) await saveForum(tx, outcome.before, outcome.db, loaded.marker, outcome.marker);
        return outcome.result;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  } catch (error) {
    explain(error);
  }
}

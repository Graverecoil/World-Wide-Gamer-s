import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { EMPTY_CHANNELS } from "@/lib/channels";
import { assertProductionConfig } from "@/lib/runtime-config";
import { withForum } from "@/lib/persist";
import { nameColorValue, VOICE_ROOMS } from "@/lib/constants";
import { isOnline } from "@/lib/presence";
import { canModerate, canStaffChat, hasFullAccess, isStaff, type CatalogEdit, type ChatMessage, type ClientState, type CustomBoard, type DB, type MentionPing, type Role, type StreamChannels, type Thread, type Ticket, type User, type Warning } from "@/lib/types";
import { knownCatalogKey } from "@/lib/catalog";

const SCRYPT = { N: 16384, r: 8, p: 1 } as const;

export function nid(prefix: string) {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32, SCRYPT).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 32, SCRYPT);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export const DUMMY_HASH = hashPassword("wwg-dummy-password");

function normalizePings(raw: unknown): MentionPing[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const ping = item as Partial<MentionPing>;
    if (typeof ping.id !== "string" || typeof ping.userId !== "string" || typeof ping.text !== "string" || typeof ping.href !== "string") return [];
    if (!ping.href.startsWith("/chat/") && !ping.href.startsWith("/boards/")) return [];
    return [
      {
        id: ping.id,
        userId: ping.userId,
        fromId: typeof ping.fromId === "string" ? ping.fromId : "",
        fromName: typeof ping.fromName === "string" ? ping.fromName.slice(0, 16) : "",
        text: ping.text.slice(0, 160),
        href: ping.href.slice(0, 120),
        createdAt: typeof ping.createdAt === "number" ? ping.createdAt : Date.now(),
        seenAt: typeof ping.seenAt === "number" ? ping.seenAt : 0,
      },
    ];
  });
}

function normalizeWarnings(raw: unknown): Warning[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const warning = item as Partial<Warning>;
    if (typeof warning.id !== "string" || typeof warning.userId !== "string" || typeof warning.reason !== "string") return [];
    return [
      {
        id: warning.id,
        userId: warning.userId,
        reason: warning.reason.slice(0, 160),
        fromId: typeof warning.fromId === "string" ? warning.fromId : "",
        createdAt: typeof warning.createdAt === "number" ? warning.createdAt : Date.now(),
        seenAt: typeof warning.seenAt === "number" ? warning.seenAt : 0,
      },
    ];
  });
}

function normalizeTickets(raw: unknown): Ticket[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const ticket = item as Ticket;
    if (typeof ticket.id !== "string" || typeof ticket.authorId !== "string" || typeof ticket.subject !== "string") return [];
    return [
      {
        id: ticket.id,
        authorId: ticket.authorId,
        subject: ticket.subject,
        body: typeof ticket.body === "string" ? ticket.body : "",
        status: ticket.status === "closed" ? "closed" : "open",
        createdAt: typeof ticket.createdAt === "number" ? ticket.createdAt : Date.now(),
        replies: Array.isArray(ticket.replies)
          ? ticket.replies.filter((reply) => reply && typeof reply.id === "string" && typeof reply.authorId === "string" && typeof reply.body === "string")
          : [],
      },
    ];
  });
}

function normalizeVoiceNames(raw: unknown) {
  const names: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return names;
  const saved = raw as Record<string, unknown>;
  for (const room of VOICE_ROOMS) {
    const value = saved[room.slug];
    if (typeof value !== "string") continue;
    const name = value.replace(/\s+/g, " ").trim().slice(0, 32);
    if (name.length >= 2 && name !== room.name) names[room.slug] = name;
  }
  return names;
}

function recoveryMarker(current: string) {
  const next = process.env.WWG_RECOVER_PASSWORD;
  if (!next || next.length < 8 || next.length > 72) return current;
  return createHash("sha256").update(next).digest("hex");
}

function applyCreatorRecovery(db: DB, currentMarker: string) {
  const marker = recoveryMarker(currentMarker);
  if (!process.env.WWG_RECOVER_PASSWORD || marker === currentMarker) return { changed: false, marker: currentMarker };
  const creator = db.users.find((user) => user.role === "creator");
  if (!creator) return { changed: false, marker: currentMarker };
  creator.passwordHash = hashPassword(process.env.WWG_RECOVER_PASSWORD);
  creator.resetTokenHash = "";
  creator.resetExpires = 0;
  db.sessions = db.sessions.filter((session) => session.userId !== creator.id);
  return { changed: true, marker };
}

function normalizeRole(role: string | undefined, id: string, username: string): Role {
  if (role === "creator") return "creator";
  if (role === "owner" || role === "co-owner" || role === "admin" || role === "moderator" || role === "member") return role;
  if (role === "staff") {
    if (id === "night" || username.toLowerCase() === "nightwatch") return "owner";
    if (id === "north" || username.toLowerCase() === "northdesk") return "admin";
    return "moderator";
  }
  return "member";
}

function normalize(raw: Partial<DB>): DB {
  const users = raw.users ?? [];
  const creators = (raw.creators ?? []).map((creator) => {
    const linked =
      creator.userId ??
      users.find(
        (user) =>
          user.username.toLowerCase() === creator.name.toLowerCase() ||
          user.username.toLowerCase() === creator.handle.toLowerCase(),
      )?.id ??
      null;
    return { ...creator, userId: linked, supportedBy: creator.supportedBy ?? [] };
  });
  return {
    version: 1,
    users: users.map((user) => ({
      ...user,
      role: normalizeRole(user.role, user.id, user.username ?? ""),
      banned: user.banned === true,
      streamer: user.streamer === true,
      recruiter: user.recruiter === true,
      headAdmin: user.headAdmin === true,
      eventOrganiser: user.eventOrganiser === true,
      vip: user.vip === true || (user.badges ?? []).includes("platinum-vip"),
      badges: [...new Set((user.badges ?? []).map((id) => (id === "neon-tag" ? "name-colour" : id === "highlight" ? "name-animate" : id)).filter((id) => id !== "recruit" && id !== "night-owl"))],
      nameColor: nameColorValue(user.nameColor),
      nameColor2: nameColorValue(user.nameColor2),
      nameAnimate: user.nameAnimate === true,
      rulesAcceptedAt: user.rulesAcceptedAt === 0 ? 0 : typeof user.rulesAcceptedAt === "number" && user.rulesAcceptedAt > 0 ? user.rulesAcceptedAt : user.joinedAt || Date.now(),
      lastSeenAt: typeof user.lastSeenAt === "number" ? user.lastSeenAt : 0,
      channels: {
        twitch: user.channels?.twitch ?? "",
        kick: user.channels?.kick ?? "",
        youtube: user.channels?.youtube ?? "",
        tiktok: user.channels?.tiktok ?? "",
      } satisfies StreamChannels,
    })),
    sessions: raw.sessions ?? [],
    threads: (raw.threads ?? []).map((thread) => ({ ...thread, approved: thread.approved !== false })),
    messages: raw.messages ?? [],
    artworks: raw.artworks ?? [],
    clips: raw.clips ?? [],
    appreciations: raw.appreciations ?? [],
    supports: raw.supports ?? [],
    creators,
    livePings: raw.livePings ?? [],
    voice: raw.voice ?? [],
    voiceSignals: raw.voiceSignals ?? [],
    voiceNames: normalizeVoiceNames(raw.voiceNames),
    memberRequests: raw.memberRequests ?? [],
    warnings: normalizeWarnings(raw.warnings),
    pings: normalizePings(raw.pings),
    tickets: normalizeTickets(raw.tickets),
    customBoards: normalizeCustomBoards(raw.customBoards),
    catalogEdits: normalizeCatalog(raw.catalogEdits),
    liveCheckedAt: typeof raw.liveCheckedAt === "number" ? raw.liveCheckedAt : 0,
  };
}

const BOARD_TONES = new Set(["red", "blue", "split", "cyan", "vice", "purple", "silver"]);

function normalizeCatalog(raw: unknown): CatalogEdit[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const edit = item as Partial<CatalogEdit>;
    if (typeof edit.key !== "string" || !knownCatalogKey(edit.key) || seen.has(edit.key)) return [];
    seen.add(edit.key);
    const name = typeof edit.name === "string" ? edit.name.replace(/\s+/g, " ").trim().slice(0, 40) : "";
    return [{ key: edit.key, name: name.length >= 2 ? name : "", hidden: edit.hidden === true }];
  });
}

function normalizeCustomBoards(raw: unknown): CustomBoard[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const board = item as Partial<CustomBoard>;
    if (typeof board.slug !== "string" || !/^[a-z0-9-]{2,32}$/.test(board.slug)) return [];
    if (typeof board.name !== "string" || board.name.trim().length < 2) return [];
    const tone = BOARD_TONES.has(board.tone ?? "") ? board.tone : "silver";
    return [
      {
        slug: board.slug,
        name: board.name.trim().slice(0, 40),
        short: typeof board.short === "string" && board.short.trim() ? board.short.trim().slice(0, 8) : board.name.trim().slice(0, 8).toUpperCase(),
        blurb: typeof board.blurb === "string" ? board.blurb.slice(0, 180) : "",
        tone: tone as CustomBoard["tone"],
        place: board.place === "floor" ? "floor" : "board",
        createdAt: typeof board.createdAt === "number" ? board.createdAt : Date.now(),
      },
    ];
  });
}

function finishRead(raw: Partial<DB>, marker: string) {
  const db = normalize(raw);
  const recovery = applyCreatorRecovery(db, marker);
  const changed =
    recovery.changed ||
    (raw.users ?? []).some(
      (user, index) => user.role !== db.users[index]?.role || (user.streamer === true) !== (db.users[index]?.streamer === true),
    );
  return { db, changed, marker: recovery.marker };
}

function shouldWrite(result: object) {
  const failed = "error" in result && Boolean((result as { error?: string }).error);
  const skip = "skipWrite" in result && Boolean((result as { skipWrite?: boolean }).skipWrite);
  return !failed && !skip;
}

function prepare() {
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") return;
  assertProductionConfig();
}

function opened(state: { db: DB; marker: string }) {
  const before = structuredClone(state.db);
  const ready = finishRead(state.db, state.marker);
  return { ready, before };
}

export async function readDb(): Promise<DB> {
  prepare();
  const peek = await withForum(
    (state) => {
      const next = opened(state);
      return {
        result: { db: next.ready.db, changed: next.ready.changed },
        write: false,
        db: next.ready.db,
        before: next.before,
        marker: next.ready.marker,
      };
    },
    { lock: false },
  );
  if (!peek.changed) return peek.db;
  await updateDb(() => ({ ok: true }));
  return withForum(
    (state) => {
      const next = opened(state);
      return { result: next.ready.db, write: false, db: next.ready.db, before: next.before, marker: next.ready.marker };
    },
    { lock: false },
  );
}

export function updateDb<T extends object>(fn: (db: DB) => T): Promise<T> {
  prepare();
  return withForum((state) => {
    const next = opened(state);
    const result = fn(next.ready.db);
    return { result, write: shouldWrite(result), db: next.ready.db, before: next.before, marker: next.ready.marker };
  });
}

export function emptyState(): ClientState {
  return {
    user: null,
    members: [],
    threads: [],
    messages: [],
    artworks: [],
    clips: [],
    appreciations: [],
    supports: [],
    creators: [],
    livePings: [],
    memberRequests: [],
    warnings: [],
    pings: [],
    tickets: [],
    customBoards: [],
    catalogEdits: [],
    onlineCount: 0,
  };
}

export function toPublic(user: User) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    streamer: user.streamer === true,
    recruiter: user.recruiter === true,
    headAdmin: user.headAdmin === true,
    eventOrganiser: user.eventOrganiser === true,
    vip: user.vip === true,
    points: user.points,
    badges: user.badges,
    nameColor: nameColorValue(user.nameColor),
    nameColor2: nameColorValue(user.nameColor2),
    nameAnimate: user.nameAnimate === true,
    title: user.title,
    bio: user.bio,
    joinedAt: user.joinedAt,
    channels: user.channels ?? { ...EMPTY_CHANNELS },
    banned: user.banned === true,
  };
}

export function serialize(db: DB, userId: string): ClientState {
  const me = db.users.find((user) => user.id === userId);
  if (!me) return emptyState();
  const open = (me.rulesAcceptedAt ?? 0) > 0;
  const staffChat = canStaffChat(me);
  const ownersChat = hasFullAccess(me.role);
  return {
    user: { ...toPublic(me), email: me.email, rulesAccepted: open },
    members: open ? db.users.map(toPublic).sort((a, b) => a.username.localeCompare(b.username)) : [],
    threads: !open
      ? []
      : db.threads.filter((thread) => thread.approved !== false || thread.authorId === me.id || canModerate(me.role)),
    messages: open
      ? db.messages.filter((message) => {
          if (message.room === "staff") return staffChat;
          if (message.room === "owners") return ownersChat;
          return true;
        })
      : [],
    artworks: open ? db.artworks : [],
    clips: open ? db.clips : [],
    appreciations: open ? db.appreciations : [],
    supports: open ? db.supports : [],
    creators: open ? db.creators : [],
    livePings: open ? db.livePings : [],
    memberRequests: open && (hasFullAccess(me.role) || me.role === "admin") ? db.memberRequests : [],
    warnings: open ? db.warnings.filter((warning) => warning.userId === me.id && !warning.seenAt) : [],
    pings: open ? db.pings.filter((ping) => ping.userId === me.id && !ping.seenAt).slice(-12) : [],
    tickets: !open ? [] : canModerate(me.role) ? db.tickets : db.tickets.filter((ticket) => ticket.authorId === me.id),
    customBoards: open ? db.customBoards : [],
    catalogEdits: open ? db.catalogEdits : [],
    onlineCount: open && isStaff(me.role) ? db.users.filter((member) => member.banned !== true && isOnline(member.lastSeenAt)).length : 0,
  };
}

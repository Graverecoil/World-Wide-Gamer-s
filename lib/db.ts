import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import fs from "fs";
import path from "path";
import { EMPTY_CHANNELS } from "@/lib/channels";
import { assertProductionConfig, usesDatabase } from "@/lib/runtime-config";
import { withForumLock } from "@/lib/store";
import { nameColorValue, VOICE_ROOMS } from "@/lib/constants";
import { canModerate, canStaffChat, hasFullAccess, type ChatMessage, type ClientState, type CustomBoard, type DB, type Role, type StreamChannels, type Thread, type Ticket, type User, type Warning } from "@/lib/types";

const SCRYPT = { N: 16384, r: 8, p: 1 } as const;
const file = path.join(process.cwd(), "data", "forum.json");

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

function seed(): DB {
  return emptyDb();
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

function emptyDb(): DB {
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
    tickets: [],
    customBoards: [],
  };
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
  if (!usesDatabase()) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(path.join(path.dirname(file), "recovery.marker"), marker);
  }
  return { changed: true, marker };
}

function fileRecoveryMarker() {
  const markerFile = path.join(path.dirname(file), "recovery.marker");
  return fs.existsSync(markerFile) ? fs.readFileSync(markerFile, "utf8") : "";
}

function writeDb(db: DB) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  const bak = `${file}.bak`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  if (fs.existsSync(file)) fs.copyFileSync(file, bak);
  if (fs.existsSync(file)) fs.rmSync(file);
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.copyFileSync(tmp, file);
    fs.rmSync(tmp, { force: true });
  }
}

function readRaw(): Partial<DB> | null {
  for (const candidate of [file, `${file}.bak`]) {
    if (!fs.existsSync(candidate)) continue;
    try {
      return JSON.parse(fs.readFileSync(candidate, "utf8")) as Partial<DB>;
    } catch {
      continue;
    }
  }
  return null;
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
    tickets: normalizeTickets(raw.tickets),
    customBoards: normalizeCustomBoards(raw.customBoards),
    liveCheckedAt: typeof raw.liveCheckedAt === "number" ? raw.liveCheckedAt : 0,
  };
}

const BOARD_TONES = new Set(["red", "blue", "split", "cyan", "vice", "purple", "silver"]);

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

function readDbFile(): DB {
  if (!fs.existsSync(file) && !fs.existsSync(`${file}.bak`)) {
    const db = process.env.WWG_DEMO === "1" ? seed() : emptyDb();
    writeDb(db);
    return db;
  }
  const raw = readRaw();
  if (!raw) throw new Error("The forum database could not be read. Restore data/forum.json.bak and start again.");
  const ready = finishRead(raw, fileRecoveryMarker());
  if (ready.changed) writeDb(ready.db);
  return ready.db;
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

export async function readDb(): Promise<DB> {
  prepare();
  if (!usesDatabase()) return readDbFile();
  return withForumLock(async (state) => {
    const ready = finishRead(state.doc, state.marker);
    return { result: ready.db, doc: ready.changed ? ready.db : undefined, marker: ready.changed ? ready.marker : undefined };
  });
}

export async function needsSetup() {
  return (await readDb()).users.length === 0;
}

let queue: Promise<void> = Promise.resolve();

export function updateDb<T extends object>(fn: (db: DB) => T): Promise<T> {
  prepare();
  if (usesDatabase()) {
    return withForumLock(async (state) => {
      const ready = finishRead(state.doc, state.marker);
      const result = fn(ready.db);
      const write = shouldWrite(result);
      return { result, doc: write ? ready.db : undefined, marker: write ? ready.marker : undefined };
    });
  }
  const run = queue.then(() => {
    const db = readDbFile();
    const result = fn(db);
    if (shouldWrite(result)) writeDb(db);
    return result;
  });
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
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
    tickets: [],
    customBoards: [],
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
    tickets: !open ? [] : canModerate(me.role) ? db.tickets : db.tickets.filter((ticket) => ticket.authorId === me.id),
    customBoards: open ? db.customBoards : [],
  };
}

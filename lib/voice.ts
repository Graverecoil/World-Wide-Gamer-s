import { voiceBySlug } from "@/lib/constants";
import { nid } from "@/lib/db";
import { canModerate, hasFullAccess, type DB, type User } from "@/lib/types";
import { clean } from "@/lib/validate";

const STALE = 15_000;
const SIGNAL_TTL = 20_000;
const CHANNEL_CAP = 8;

export type VoiceSnapshot = {
  seats: { userId: string; room: string; muted: boolean }[];
  staffVoice: number;
  ownersVoice: number;
  signals: { fromId: string; data: unknown }[];
  room: string | null;
  names: Record<string, string>;
};

function fail(error: string, status = 400) {
  return { error, status };
}

export function voiceDirty(db: DB, now = Date.now()) {
  return db.voice.some((seat) => now - seat.seenAt >= STALE) || db.voiceSignals.some((signal) => now - signal.createdAt >= SIGNAL_TTL);
}

export function pruneVoice(db: DB, now = Date.now()) {
  db.voice = db.voice.filter((seat) => now - seat.seenAt < STALE);
  db.voiceSignals = db.voiceSignals.filter((signal) => now - signal.createdAt < SIGNAL_TTL);
  if (db.voiceSignals.length > 500) db.voiceSignals = db.voiceSignals.slice(-500);
}

export function voiceView(db: DB, user: User, take: boolean): VoiceSnapshot {
  pruneVoice(db);
  const staff = canModerate(user.role);
  const owners = hasFullAccess(user.role);
  const staffVoice = db.voice.filter((seat) => seat.room === "staff-voice").length;
  const ownersVoice = db.voice.filter((seat) => seat.room === "owners-voice").length;
  const seats = db.voice
    .filter((seat) => {
      if (seat.room === "staff-voice") return staff;
      if (seat.room === "owners-voice") return owners;
      return true;
    })
    .map((seat) => ({ userId: seat.userId, room: seat.room, muted: seat.muted }));
  const mine = db.voice.find((seat) => seat.userId === user.id);
  let signals: { fromId: string; data: unknown }[] = [];
  if (take && mine) {
    const pending = db.voiceSignals.filter((signal) => signal.toId === user.id && signal.room === mine.room);
    const ids = new Set(pending.map((signal) => signal.id));
    db.voiceSignals = db.voiceSignals.filter((signal) => !ids.has(signal.id));
    signals = pending.flatMap((signal) => {
      try {
        return [{ fromId: signal.fromId, data: JSON.parse(signal.data) as unknown }];
      } catch {
        return [];
      }
    });
  }
  return { seats, staffVoice, ownersVoice, signals, room: mine?.room ?? null, names: { ...(db.voiceNames ?? {}) } };
}

export function renameVoice(db: DB, user: User, roomSlug: string, rawName: string) {
  if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can rename a voice channel.", 403);
  const room = voiceBySlug(roomSlug);
  if (!room) return fail("That voice channel does not exist.");
  if (!db.voiceNames) db.voiceNames = {};
  const name = clean(rawName, 32);
  if (!name || name === room.name) {
    delete db.voiceNames[room.slug];
    return voiceView(db, user, false);
  }
  if (name.length < 2) return fail("Give the channel at least two characters.");
  db.voiceNames[room.slug] = name;
  return voiceView(db, user, false);
}

export function joinVoice(db: DB, user: User, roomSlug: string, muted: boolean) {
  pruneVoice(db);
  const room = voiceBySlug(roomSlug);
  if (!room) return fail("That voice channel does not exist.");
  if (room.ownersOnly && !hasFullAccess(user.role)) return fail("Owners Voice is for owners, co-owners, and the site creator.", 403);
  if (room.staffOnly && !canModerate(user.role)) return fail("Staff Voice is for owners and admins.", 403);
  const others = db.voice.filter((seat) => seat.room === room.slug && seat.userId !== user.id);
  if (others.length >= CHANNEL_CAP) return fail("That channel is full. Try the next one.");
  db.voice = db.voice.filter((seat) => seat.userId !== user.id);
  db.voiceSignals = db.voiceSignals.filter((signal) => signal.fromId !== user.id && signal.toId !== user.id);
  db.voice.push({ userId: user.id, room: room.slug, muted, seenAt: Date.now() });
  return voiceView(db, user, false);
}

export function leaveVoice(db: DB, user: User) {
  pruneVoice(db);
  db.voice = db.voice.filter((seat) => seat.userId !== user.id);
  db.voiceSignals = db.voiceSignals.filter((signal) => signal.fromId !== user.id && signal.toId !== user.id);
  return voiceView(db, user, false);
}

export function beatVoice(db: DB, user: User, muted: boolean) {
  pruneVoice(db);
  const seat = db.voice.find((item) => item.userId === user.id);
  if (!seat) return fail("Join a channel first.");
  seat.seenAt = Date.now();
  seat.muted = muted;
  return { ok: true as const };
}

function packSignal(data: unknown) {
  if (!data || typeof data !== "object") return "";
  const record = data as Record<string, unknown>;
  if (record.description && typeof record.description === "object") {
    const desc = record.description as Record<string, unknown>;
    if (desc.type !== "offer" && desc.type !== "answer") return "";
    if (typeof desc.sdp !== "string" || desc.sdp.length > 20_000) return "";
    return JSON.stringify({ description: { type: desc.type, sdp: desc.sdp } });
  }
  if (record.candidate && typeof record.candidate === "object") {
    const cand = record.candidate as Record<string, unknown>;
    if (typeof cand.candidate !== "string" || cand.candidate.length > 2000) return "";
    return JSON.stringify({
      candidate: {
        candidate: cand.candidate,
        sdpMid: typeof cand.sdpMid === "string" ? cand.sdpMid : null,
        sdpMLineIndex: typeof cand.sdpMLineIndex === "number" ? cand.sdpMLineIndex : null,
      },
    });
  }
  return "";
}

export function signalVoice(db: DB, user: User, toId: string, data: unknown) {
  pruneVoice(db);
  const mine = db.voice.find((seat) => seat.userId === user.id);
  if (!mine) return fail("Join a channel first.");
  if (!toId || toId === user.id) return fail("Pick someone in the channel.");
  const peer = db.voice.find((seat) => seat.userId === toId && seat.room === mine.room);
  if (!peer) return fail("They left the channel.");
  const packed = packSignal(data);
  if (!packed) return fail("Bad voice signal.");
  db.voiceSignals.push({
    id: nid("vs"),
    room: mine.room,
    fromId: user.id,
    toId,
    data: packed,
    createdAt: Date.now(),
  });
  const outbound = db.voiceSignals.filter((signal) => signal.fromId === user.id);
  if (outbound.length > 40) {
    const drop = new Set(outbound.slice(0, outbound.length - 40).map((signal) => signal.id));
    db.voiceSignals = db.voiceSignals.filter((signal) => !drop.has(signal.id));
  }
  return { ok: true as const };
}

import { BOARDS, ROOMS } from "@/lib/constants";
import { nid } from "@/lib/db";
import { canStaffChat, hasFullAccess, type DB, type User } from "@/lib/types";

const TAG = /@\(([^)]{1,40})\)/g;
const EVERYONE = /@everyone\b/i;
const KEEP_SEEN_MS = 7 * 86400_000;

export function wantsEveryone(text: string) {
  return EVERYONE.test(text);
}

export function taggedNames(text: string) {
  const names: string[] = [];
  for (const match of text.matchAll(TAG)) {
    const name = match[1]?.replace(/\s+/g, " ").trim() ?? "";
    if (name) names.push(name);
  }
  return names;
}

export function mentionDenied(user: User, text: string) {
  if (wantsEveryone(text) && !hasFullAccess(user.role)) {
    return "Only the site creator, an owner, or a co-owner can tag everyone with @everyone.";
  }
  return "";
}

function canSeeChat(member: User, room: { staffOnly?: boolean; ownersOnly?: boolean }) {
  if (member.banned) return false;
  if (room.ownersOnly && !hasFullAccess(member.role)) return false;
  if (room.staffOnly && !canStaffChat(member)) return false;
  return true;
}

function boardName(db: DB, slug: string) {
  return BOARDS.find((board) => board.slug === slug)?.name ?? db.customBoards.find((board) => board.slug === slug)?.name ?? "a board";
}

function addPing(db: DB, userId: string, from: User, text: string, href: string) {
  db.pings.push({
    id: nid("p"),
    userId,
    fromId: from.id,
    fromName: from.username,
    text,
    href,
    createdAt: Date.now(),
    seenAt: 0,
  });
}

function prunePings(db: DB) {
  const cutoff = Date.now() - KEEP_SEEN_MS;
  db.pings = db.pings.filter((ping) => !ping.seenAt || ping.seenAt > cutoff);
}

export function pingChat(db: DB, from: User, roomSlug: string, body: string) {
  const room = ROOMS.find((item) => item.slug === roomSlug);
  if (!room) return;
  const href = `/chat/${room.slug}`;
  const targets = new Set<string>();
  if (wantsEveryone(body) && hasFullAccess(from.role)) {
    for (const member of db.users) {
      if (member.id !== from.id && canSeeChat(member, room)) targets.add(member.id);
    }
  }
  for (const name of taggedNames(body)) {
    const member = db.users.find((item) => item.username.toLowerCase() === name.toLowerCase());
    if (member && member.id !== from.id && canSeeChat(member, room)) targets.add(member.id);
  }
  for (const userId of targets) {
    const everyone = wantsEveryone(body) && hasFullAccess(from.role);
    addPing(db, userId, from, everyone ? `${from.username} tagged everyone in ${room.name}.` : `${from.username} tagged you in ${room.name}.`, href);
  }
  prunePings(db);
}

export function pingBoard(db: DB, from: User, board: string, threadId: string, text: string) {
  const href = `/boards/${board}/${threadId}`;
  const place = boardName(db, board);
  const targets = new Set<string>();
  if (wantsEveryone(text) && hasFullAccess(from.role)) {
    for (const member of db.users) {
      if (member.id !== from.id && member.banned !== true) targets.add(member.id);
    }
  }
  for (const name of taggedNames(text)) {
    const member = db.users.find((item) => item.username.toLowerCase() === name.toLowerCase());
    if (member && member.id !== from.id && member.banned !== true) targets.add(member.id);
  }
  for (const userId of targets) {
    const everyone = wantsEveryone(text) && hasFullAccess(from.role);
    addPing(db, userId, from, everyone ? `${from.username} tagged everyone on ${place}.` : `${from.username} tagged you on ${place}.`, href);
  }
  prunePings(db);
}

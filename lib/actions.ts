import { readChannels } from "@/lib/channels";
import { BOARDS, CLIP_GAMES, GOLD_VIP_BADGE, hasGoldVip, nameAnimatePair, nameTonePair, PLATFORMS, POINTS, REWARDS, ROOMS, solidColorValue, WARNING_REASONS } from "@/lib/constants";
import { hashPassword, nid, serialize, verifyPassword } from "@/lib/db";
import { creatorIsUser } from "@/lib/people";
import { canModerate, canStaffChat, hasFullAccess, type ClientState, type CustomBoard, type DB, type Role, type User } from "@/lib/types";
import { hasSwear } from "@/lib/language";
import { clipPostError, normalizeClipInput } from "@/lib/clip-media";
import { isHidden, knownCatalogKey } from "@/lib/catalog";
import { MANUAL_LIVE_MS, platformFromLive } from "@/lib/format";
import { clean, cleanBlock, EMAIL, parseImage, safeHttpUrl, USERNAME } from "@/lib/validate";
import { mentionDenied, pingBoard, pingChat } from "@/lib/mentions";

const DAY = 86400_000;

type Fail = { error: string; status?: number };
type Ok = ClientState & { flash: string; createdId?: string };

function fail(error: string, status = 400): Fail {
  return { error, status };
}

function ok(db: DB, userId: string, flash: string, createdId?: string): Ok {
  return { ...serialize(db, userId), flash, ...(createdId ? { createdId } : {}) };
}

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

function applyMemberAction(db: DB, kind: "ban" | "remove" | "unban", targetId: string): Fail | { flash: string } {
  const target = db.users.find((member) => member.id === targetId);
  if (!target) return fail("That member is gone.");
  if (hasFullAccess(target.role)) return fail("That account stays.", 403);
  if (kind === "unban") {
    target.banned = false;
    return { flash: `${target.username} can sign in again.` };
  }
  if (kind === "ban") {
    target.banned = true;
    db.sessions = db.sessions.filter((session) => session.userId !== target.id);
    db.voice = db.voice.filter((seat) => seat.userId !== target.id);
    return { flash: `${target.username} is banned.` };
  }
  db.sessions = db.sessions.filter((session) => session.userId !== target.id);
  db.voice = db.voice.filter((seat) => seat.userId !== target.id);
  db.memberRequests = db.memberRequests.filter((request) => request.targetId !== target.id && request.fromId !== target.id);
  db.warnings = db.warnings.filter((warning) => warning.userId !== target.id);
  db.pings = db.pings.filter((ping) => ping.userId !== target.id && ping.fromId !== target.id);
  db.users = db.users.filter((member) => member.id !== target.id);
  return { flash: `${target.username} has been removed.` };
}

const BOARD_TONES = ["red", "blue", "split", "cyan", "vice", "purple", "silver"] as const;

function setCatalog(db: DB, key: string, patch: { name?: string; hidden?: boolean }) {
  const current = db.catalogEdits.find((item) => item.key === key) ?? { key, name: "", hidden: false };
  const next = {
    key,
    name: patch.name !== undefined ? patch.name : current.name,
    hidden: patch.hidden !== undefined ? patch.hidden : current.hidden,
  };
  db.catalogEdits = db.catalogEdits.filter((item) => item.key !== key);
  if (next.name || next.hidden) db.catalogEdits.push(next);
}

function boardSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

function streamerGate(user: User): Fail | null {
  if (user.streamer) return null;
  return fail("Only members with the streamer tag can post here.", 403);
}

function losePoints(user: User, amount: number) {
  user.points = Math.max(0, user.points - amount);
}

function applySwear(user: User, ...parts: string[]) {
  if (!parts.some((part) => hasSwear(part))) return "";
  losePoints(user, POINTS.swear);
  return ` Swearing costs ${POINTS.swear} points.`;
}

export function applyAction(db: DB, user: User, type: string, payload: Record<string, unknown>, token = ""): Fail | Ok {
  if (!user.rulesAcceptedAt && type !== "acceptRules" && type !== "changePassword" && type !== "changeEmail") {
    return fail("Read the rules and agree before you use the forum.", 403);
  }
  switch (type) {
    case "acceptRules": {
      if (user.rulesAcceptedAt) return ok(db, user.id, "You already agreed to the rules.");
      user.rulesAcceptedAt = Date.now();
      return ok(db, user.id, "You agreed to the rules. Welcome in.");
    }
    case "createThread": {
      const board = clean(payload.board, 40);
      if (!BOARDS.some((item) => item.slug === board) && !db.customBoards.some((item) => item.slug === board)) return fail("That board does not exist.");
      if (isHidden(db.catalogEdits, `board:${board}`)) return fail("That board has been removed.");
      if (!hasFullAccess(user.role)) {
        if (board === "bulletin" && !canModerate(user.role)) return fail("The community bulletin is a staff area.", 403);
        if (board === "streamers" && user.role === "member" && !user.streamer) return fail("Members cannot start a thread on the streamers board.", 403);
        if (board === "events" && !canModerate(user.role) && !user.eventOrganiser) return fail("Only an event organiser, an owner, a co-owner, or an admin can start a thread on the events floor.", 403);
      }
      const title = clean(payload.title, 80);
      const body = cleanBlock(payload.body, 2000);
      if (title.length < 4) return fail("Give the thread a title.");
      if (body.length < 4) return fail("Write something for the board.");
      const denied = mentionDenied(user, `${title} ${body}`);
      if (denied) return fail(denied, 403);
      const recent = db.threads.filter((thread) => thread.authorId === user.id && thread.createdAt > Date.now() - DAY);
      if (recent.length >= 20) return fail("That is enough threads for today.");
      const thread = {
        id: nid("t"),
        board,
        title,
        body,
        authorId: user.id,
        createdAt: Date.now(),
        pinned: false,
        approved: canModerate(user.role) || (board === "streamers" && user.streamer) || (board === "events" && user.eventOrganiser),
        replies: [],
      };
      db.threads.push(thread);
      if (thread.approved) {
        user.points += POINTS.thread;
        pingBoard(db, user, board, thread.id, `${title} ${body}`);
      }
      const penalty = applySwear(user, title, body);
      if (thread.approved) return ok(db, user.id, `Thread posted. +${POINTS.thread} points.${penalty}`, thread.id);
      return ok(db, user.id, `Sent for approval. It stays hidden until an owner, a co-owner, or an admin accepts it.${penalty}`, thread.id);
    }
    case "approveThread": {
      if (!canModerate(user.role)) return fail("Only an owner, a co-owner, or an admin can approve a thread.", 403);
      const thread = db.threads.find((item) => item.id === clean(payload.id, 40));
      if (!thread) return fail("That thread is gone.");
      if (thread.approved) return ok(db, user.id, "That thread is already up.");
      thread.approved = true;
      const author = db.users.find((member) => member.id === thread.authorId);
      if (author) {
        author.points += POINTS.thread;
        pingBoard(db, author, thread.board, thread.id, `${thread.title} ${thread.body}`);
      }
      return ok(db, user.id, "Thread approved.");
    }
    case "reply": {
      const thread = db.threads.find((item) => item.id === clean(payload.threadId, 40));
      if (!thread) return fail("That thread is gone.");
      if (!thread.approved && !hasFullAccess(user.role)) return fail("Replies open after this thread is approved.", 403);
      const body = cleanBlock(payload.body, 2000);
      if (body.length < 2) return fail("Write a reply.");
      const denied = mentionDenied(user, body);
      if (denied) return fail(denied, 403);
      const recent = db.threads.reduce(
        (count, item) => count + item.replies.filter((reply) => reply.authorId === user.id && reply.createdAt > Date.now() - DAY).length,
        0,
      );
      if (recent >= 40) return fail("That is enough replies for today.");
      const reply = { id: nid("r"), authorId: user.id, body, createdAt: Date.now() };
      thread.replies.push(reply);
      user.points += POINTS.reply;
      pingBoard(db, user, thread.board, thread.id, body);
      return ok(db, user.id, `Reply posted. +${POINTS.reply} points.${applySwear(user, body)}`);
    }
    case "editThread": {
      const thread = db.threads.find((item) => item.id === clean(payload.id, 40));
      if (!thread) return fail("That thread is gone.");
      if (thread.authorId !== user.id && !canModerate(user.role)) return fail("You cannot edit that.", 403);
      const title = clean(payload.title, 80);
      const body = cleanBlock(payload.body, 2000);
      if (title.length < 4) return fail("Give the thread a title.");
      if (body.length < 4) return fail("Write something for the board.");
      thread.title = title;
      thread.body = body;
      const penalty = thread.authorId === user.id ? applySwear(user, title, body) : "";
      return ok(db, user.id, `Thread updated.${penalty}`);
    }
    case "editReply": {
      const thread = db.threads.find((item) => item.id === clean(payload.threadId, 40));
      if (!thread) return fail("That thread is gone.");
      const reply = thread.replies.find((item) => item.id === clean(payload.replyId, 40));
      if (!reply) return fail("That reply is gone.");
      if (reply.authorId !== user.id && !canModerate(user.role)) return fail("You cannot edit that.", 403);
      const body = cleanBlock(payload.body, 2000);
      if (body.length < 2) return fail("Write a reply.");
      reply.body = body;
      const penalty = reply.authorId === user.id ? applySwear(user, body) : "";
      return ok(db, user.id, `Reply updated.${penalty}`);
    }
    case "pinThread": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can pin a thread.", 403);
      const thread = db.threads.find((item) => item.id === clean(payload.id, 40));
      if (!thread) return fail("That thread is gone.");
      thread.pinned = !thread.pinned;
      return ok(db, user.id, thread.pinned ? "Thread pinned." : "Thread unpinned.");
    }
    case "deleteThread": {
      const thread = db.threads.find((item) => item.id === clean(payload.id, 40));
      if (!thread) return fail("That thread is gone.");
      if (thread.authorId !== user.id && !canModerate(user.role)) return fail("You cannot remove that.", 403);
      db.threads = db.threads.filter((item) => item.id !== thread.id);
      return ok(db, user.id, "Thread removed.");
    }
    case "deleteReply": {
      const thread = db.threads.find((item) => item.id === clean(payload.threadId, 40));
      if (!thread) return fail("That thread is gone.");
      const reply = thread.replies.find((item) => item.id === clean(payload.replyId, 40));
      if (!reply) return fail("That reply is gone.");
      if (reply.authorId !== user.id && !canModerate(user.role)) return fail("You cannot remove that.", 403);
      thread.replies = thread.replies.filter((item) => item.id !== reply.id);
      return ok(db, user.id, "Reply removed.");
    }
    case "sendMessage": {
      const slug = clean(payload.room, 40);
      const room = ROOMS.find((item) => item.slug === slug);
      if (!room) return fail("That room does not exist.");
      if (room.ownersOnly && !hasFullAccess(user.role)) return fail("Owners chat is for owners and co-owners.", 403);
      if (room.staffOnly && !canStaffChat(user)) return fail("Staff chat is for every tag except members.", 403);
      if (room.slug === "streamers" && !hasFullAccess(user.role)) {
        const denied = streamerGate(user);
        if (denied) return denied;
      }
      const body = cleanBlock(payload.body, 400);
      if (!body) return fail("Write a message.");
      const denied = mentionDenied(user, body);
      if (denied) return fail(denied, 403);
      const recentMessages = db.messages.filter((message) => message.authorId === user.id && message.createdAt > Date.now() - 10 * 60_000);
      if (recentMessages.length >= 40) return fail("Slow down a little.");
      db.messages.push({ id: nid("m"), room: room.slug, authorId: user.id, body, createdAt: Date.now() });
      pingChat(db, user, room.slug, body);
      const today = dayKey();
      if (user.chatDay !== today) {
        user.chatDay = today;
        user.chatEarned = 0;
      }
      let flash = "Sent.";
      if (user.chatEarned < POINTS.chatDailyCap) {
        user.chatEarned += POINTS.chat;
        user.points += POINTS.chat;
        flash = `Sent. +${POINTS.chat} point.`;
      }
      const roomMessages = db.messages.filter((message) => message.room === room.slug);
      if (roomMessages.length > 300) {
        const keep = new Set(roomMessages.slice(-300).map((message) => message.id));
        db.messages = db.messages.filter((message) => message.room !== room.slug || keep.has(message.id));
      }
      return ok(db, user.id, `${flash}${applySwear(user, body)}`);
    }
    case "deleteMessage": {
      const message = db.messages.find((item) => item.id === clean(payload.id, 40));
      if (!message) return fail("That message is gone.");
      if (message.room === "owners" && !hasFullAccess(user.role)) return fail("Owners only.", 403);
      if (message.room === "staff" && !canStaffChat(user)) return fail("Staff only.", 403);
      if (message.authorId !== user.id && !canModerate(user.role)) return fail("You cannot remove that.", 403);
      db.messages = db.messages.filter((item) => item.id !== message.id);
      return ok(db, user.id, "Message removed.");
    }
    case "addArtwork": {
      const title = clean(payload.title, 60);
      const caption = cleanBlock(payload.caption, 400);
      if (title.length < 2) return fail("Name the piece.");
      const image = parseImage(payload.image);
      if (!image.value) return fail(image.error ?? "Add an image.");
      const recentArt = db.artworks.filter((item) => item.authorId === user.id && item.createdAt > Date.now() - DAY);
      if (recentArt.length >= 12) return fail("That is enough artwork for today.");
      if (image.value.startsWith("data:") && db.artworks.filter((item) => item.image.startsWith("data:")).length >= 40) {
        return fail("Uploaded images are full. Use a link to the picture instead.");
      }
      db.artworks.push({
        id: nid("art"),
        authorId: user.id,
        title,
        caption,
        image: image.value,
        createdAt: Date.now(),
        likes: [],
      });
      user.points += POINTS.art;
      return ok(db, user.id, `Artwork posted. +${POINTS.art} points.${applySwear(user, title, caption)}`);
    }
    case "addClip": {
      const title = clean(payload.title, 80);
      const game = clean(payload.game, 40);
      const caption = cleanBlock(payload.caption, 500);
      const rawUrl = typeof payload.url === "string" ? payload.url.trim() : "";
      const url = rawUrl ? normalizeClipInput(rawUrl) : "";
      if (title.length < 3) return fail("Name the clip.");
      if (!CLIP_GAMES.some((item) => item.slug === game)) return fail("Pick a game.");
      if (rawUrl && !url) return fail("Clip links need to be a valid URL.");
      if (url) {
        const clipError = clipPostError(url);
        if (clipError) return fail(clipError);
      }
      if (!caption && !url) return fail("Add a description or a link.");
      const recentClips = db.clips.filter((item) => item.authorId === user.id && item.createdAt > Date.now() - DAY);
      if (recentClips.length >= 20) return fail("That is enough clips for today.");
      db.clips.push({
        id: nid("clip"),
        authorId: user.id,
        title,
        game,
        url,
        caption,
        createdAt: Date.now(),
        likes: [],
      });
      user.points += POINTS.clip;
      return ok(db, user.id, `Clip posted. +${POINTS.clip} points.${applySwear(user, title, caption)}`);
    }
    case "respect": {
      const id = clean(payload.id, 40);
      const kind = clean(payload.kind, 10);
      const item = kind === "art" ? db.artworks.find((art) => art.id === id) : kind === "clip" ? db.clips.find((clip) => clip.id === id) : undefined;
      if (!item) return fail("That post is gone.");
      if (item.authorId === user.id) return fail("Save the respect for somebody else.");
      const index = item.likes.indexOf(user.id);
      if (index >= 0) item.likes.splice(index, 1);
      else item.likes.push(user.id);
      return ok(db, user.id, index >= 0 ? "Respect removed." : "Respect sent.");
    }
    case "appreciate": {
      if (!user.streamer) {
        return fail("The streamer tag is required to thank a member who supported your live stream.");
      }
      const toName = clean(payload.toName, 16);
      const message = cleanBlock(payload.message, 280);
      if (!USERNAME.test(toName)) return fail("Tag a member by username.");
      const target = db.users.find((member) => member.username.toLowerCase() === toName.toLowerCase());
      if (!target) return fail("No member has that username.");
      if (target.id === user.id) return fail("Thank a member other than yourself.");
      const supported =
        db.supports.some((note) => note.creatorId === user.id && note.fromId === target.id) ||
        db.creators.some((creator) => creatorIsUser(creator, user) && creator.supportedBy.includes(target.id));
      if (!supported) return fail("Thank a member who supported your stream.");
      if (message.length < 8) return fail("Say why you are thankful.");
      const recent = db.appreciations.filter((note) => note.fromId === user.id && note.createdAt > Date.now() - DAY);
      if (recent.length >= 10) return fail("That is enough thanks for today.");
      db.appreciations.push({
        id: nid("a"),
        fromId: user.id,
        toId: target.id,
        toName: target.username,
        message,
        createdAt: Date.now(),
      });
      user.points += POINTS.appreciation;
      return ok(db, user.id, `Thanks sent. +${POINTS.appreciation} points.${applySwear(user, message)}`);
    }
    case "redeem": {
      const reward = REWARDS.find((item) => item.id === clean(payload.id, 40));
      if (!reward) return fail("That reward is not in the shop.");
      if (user.badges.includes(reward.id)) return fail("You already carry that one.");
      if (user.points < reward.cost) return fail("Not enough points yet.");
      const picked = "nameColor" in reward ? solidColorValue(typeof payload.color === "string" ? payload.color : "") : "";
      const tone = "twoTone" in reward ? nameTonePair(typeof payload.color === "string" ? payload.color : "", typeof payload.color2 === "string" ? payload.color2 : "") : null;
      const animated = "nameAnimate" in reward ? nameAnimatePair(typeof payload.color === "string" ? payload.color : "", typeof payload.color2 === "string" ? payload.color2 : "") : null;
      if ("nameColor" in reward && !picked) return fail("Pick a colour for your name.");
      if ("twoTone" in reward && !tone) return fail("Pick two different colours.");
      if ("nameAnimate" in reward && !animated) return fail("Pick two different colours.");
      user.points -= reward.cost;
      user.badges.push(reward.id);
      if (picked) {
        user.nameColor = picked;
        user.nameColor2 = "";
        user.nameAnimate = false;
      }
      if (tone) {
        user.nameColor = tone.start;
        user.nameColor2 = tone.end;
        user.nameAnimate = false;
      }
      if (animated) {
        user.nameColor = animated.start;
        user.nameColor2 = animated.end;
        user.nameAnimate = true;
      }
      return ok(db, user.id, `${reward.name} unlocked.`);
    }
    case "setNameColor": {
      if (!user.badges.includes("name-colour")) return fail("Buy the name colour reward first.");
      const picked = solidColorValue(typeof payload.color === "string" ? payload.color : "");
      if (!picked) return fail("Pick a colour from the list.");
      user.nameColor = picked;
      user.nameColor2 = "";
      user.nameAnimate = false;
      return ok(db, user.id, "Name colour saved.");
    }
    case "setTwoTone": {
      if (!user.badges.includes("two-tone")) return fail("Buy the two-tone name first.");
      const tone = nameTonePair(typeof payload.color === "string" ? payload.color : "", typeof payload.color2 === "string" ? payload.color2 : "");
      if (!tone) return fail("Pick two different colours.");
      user.nameColor = tone.start;
      user.nameColor2 = tone.end;
      user.nameAnimate = false;
      return ok(db, user.id, "Two-tone name saved.");
    }
    case "setNameAnimate": {
      if (!user.badges.includes("name-animate")) return fail("Buy the animated name first.");
      const animated = nameAnimatePair(typeof payload.color === "string" ? payload.color : "", typeof payload.color2 === "string" ? payload.color2 : "");
      if (!animated) return fail("Pick two different colours.");
      user.nameColor = animated.start;
      user.nameColor2 = animated.end;
      user.nameAnimate = true;
      return ok(db, user.id, "Animated name saved.");
    }
    case "changePassword": {
      const current = typeof payload.current === "string" ? payload.current : "";
      const next = typeof payload.next === "string" ? payload.next : "";
      if (!verifyPassword(current, user.passwordHash)) return fail("Current password is wrong.");
      if (next.length < 8 || next.length > 72) return fail("Use a password of at least 8 characters.");
      if (next === current) return fail("Pick a different password.");
      user.passwordHash = hashPassword(next);
      user.resetTokenHash = "";
      user.resetExpires = 0;
      db.sessions = db.sessions.filter((session) => session.userId !== user.id || session.token === token);
      return ok(db, user.id, "Password updated. Other sessions were signed out.");
    }
    case "changeEmail": {
      const current = typeof payload.current === "string" ? payload.current : "";
      const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
      if (!verifyPassword(current, user.passwordHash)) return fail("Current password is wrong.");
      if (!EMAIL.test(email)) return fail("Enter a valid email.");
      if (db.users.some((member) => member.id !== user.id && member.email === email)) return fail("That email is already registered.");
      if (email === user.email) return fail("That is already your email.");
      user.email = email;
      return ok(db, user.id, "Email updated.");
    }
    case "setMemberPassword": {
      if (user.role !== "creator" && user.role !== "owner") return fail("Only the site creator or an owner can set a member password.", 403);
      const target = db.users.find((member) => member.id === clean(payload.id, 40));
      if (!target) return fail("That member is gone.");
      if (target.role === "creator" || target.id === user.id) return fail("Change that password from the profile page.", 403);
      const next = typeof payload.password === "string" ? payload.password : "";
      if (next.length < 8 || next.length > 72) return fail("Use a password of at least 8 characters.");
      target.passwordHash = hashPassword(next);
      target.resetTokenHash = "";
      target.resetExpires = 0;
      db.sessions = db.sessions.filter((session) => session.userId !== target.id);
      return ok(db, user.id, `${target.username} has a new password and was signed out.`);
    }
    case "updateProfile": {
      if (payload.channels !== undefined) {
        const parsed = readChannels(payload.channels);
        if ("error" in parsed) return fail(parsed.error);
        user.channels = parsed.channels;
      }
      let penalty = "";
      if (typeof payload.bio === "string") {
        user.bio = clean(payload.bio, 160);
        penalty = applySwear(user, user.bio);
      }
      return ok(db, user.id, `Profile saved.${penalty}`);
    }
    case "tagSupport": {
      const streamer = db.users.find((member) => member.id === clean(payload.streamerId, 40));
      if (!streamer?.streamer) return fail("Pick a member with the streamer tag.");
      if (streamer.id === user.id) return fail("Post a streamer other than yourself.");
      const message = cleanBlock(payload.message, 240);
      if (message.length < 8) return fail("Tell them you supported the stream.");
      const recent = db.supports.filter((note) => note.fromId === user.id && note.createdAt > Date.now() - DAY);
      if (recent.length >= 12) return fail("That is enough support posts for today.");
      const already = recent.some((note) => note.creatorId === streamer.id);
      if (already) return fail("You already posted this streamer today.");
      const first = !db.supports.some((note) => note.fromId === user.id && note.creatorId === streamer.id);
      db.supports.push({
        id: nid("sup"),
        fromId: user.id,
        creatorId: streamer.id,
        message,
        createdAt: Date.now(),
      });
      let flash = `${streamer.username} is posted. They can see that you supported the stream.`;
      if (first) {
        user.points += POINTS.support;
        flash = `${streamer.username} is posted. +${POINTS.support} points.`;
      }
      return ok(db, user.id, `${flash}${applySwear(user, message)}`);
    }
    case "deleteSupport": {
      const note = db.supports.find((item) => item.id === clean(payload.id, 40));
      if (!note) return fail("That tag is gone.");
      if (note.fromId !== user.id && !canModerate(user.role)) return fail("You cannot remove that.", 403);
      db.supports = db.supports.filter((item) => item.id !== note.id);
      return ok(db, user.id, "Support tag removed.");
    }
    case "supportCreator": {
      const creator = db.creators.find((item) => item.id === clean(payload.id, 40));
      if (!creator) return fail("That creator is not on the list.");
      if (creator.supportedBy.includes(user.id)) return fail("You are already supporting them.");
      creator.supportedBy.push(user.id);
      user.points += POINTS.support;
      return ok(db, user.id, `Support noted. +${POINTS.support} points.`);
    }
    case "nominateCreator": {
      const nominations = db.creators.filter((creator) => creator.nominatedBy === user.id);
      if (nominations.length >= 3) return fail("You have used your three nominations.");
      const name = clean(payload.name, 32);
      const platform = clean(payload.platform, 20);
      const handle = clean(payload.handle, 32).replace(/^@/, "");
      const focus = clean(payload.focus, 40);
      const blurb = cleanBlock(payload.blurb, 240);
      const schedule = clean(payload.schedule, 60);
      const rawLink = typeof payload.link === "string" ? payload.link.trim() : "";
      const link = rawLink ? safeHttpUrl(rawLink) : "";
      if (!(PLATFORMS as readonly string[]).includes(platform)) return fail("Pick a platform.");
      if (name.length < 2 || handle.length < 2 || blurb.length < 8) {
        return fail("Add the creator, their handle, and why the crew should back them.");
      }
      if (rawLink && !link) return fail("Creator links need to be a valid URL.");
      db.creators.push({
        id: nid("c"),
        name,
        platform,
        handle,
        focus,
        blurb,
        schedule,
        link,
        official: false,
        supportedBy: [user.id],
        nominatedBy: user.id,
        userId: null,
      });
      user.points += POINTS.support;
      return ok(db, user.id, `Nomination posted. +${POINTS.support} points.${applySwear(user, name, blurb, focus, schedule)}`);
    }
    case "addBoard": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can add a board or floor.", 403);
      if (db.customBoards.length >= 24) return fail("That is enough added boards and floors.");
      const name = clean(payload.name, 40);
      const blurb = cleanBlock(payload.blurb, 180);
      const place = payload.place === "floor" ? "floor" : payload.place === "board" ? "board" : "";
      const tone = BOARD_TONES.includes(payload.tone as (typeof BOARD_TONES)[number]) ? (payload.tone as CustomBoard["tone"]) : "silver";
      if (!place) return fail("Choose a board or a floor.");
      if (name.length < 2) return fail("Give it a name.");
      if (blurb.length < 8) return fail("Add a short description.");
      const slug = boardSlug(name);
      if (slug.length < 2) return fail("Use letters or numbers in the name.");
      if (BOARDS.some((item) => item.slug === slug) || db.customBoards.some((item) => item.slug === slug)) {
        return fail("That name is already in use.");
      }
      const short = name.replace(/[^a-z0-9]/gi, "").slice(0, 8).toUpperCase() || "NEW";
      db.customBoards.push({ slug, name, short, blurb, tone, place, createdAt: Date.now() });
      const listed = place === "floor" ? `${name} is on the floors list.` : `${name} is on the boards list.`;
      return ok(db, user.id, `${listed}${applySwear(user, name, blurb)}`);
    }
    case "removeBoard": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can remove an added board or floor.", 403);
      const slug = clean(payload.slug, 40);
      const board = db.customBoards.find((item) => item.slug === slug);
      if (!board) return fail("That added board is already gone.");
      if (db.threads.some((thread) => thread.board === board.slug)) return fail("Remove the threads on it first.");
      db.customBoards = db.customBoards.filter((item) => item.slug !== board.slug);
      db.catalogEdits = db.catalogEdits.filter((item) => item.key !== `custom:${board.slug}`);
      return ok(db, user.id, `${board.name} has been removed.`);
    }
    case "renameCatalog": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can rename a board or floor.", 403);
      const key = typeof payload.key === "string" ? payload.key.trim() : "";
      const name = clean(payload.name, 40);
      if (!knownCatalogKey(key)) return fail("That board or floor is not on the list.");
      if (name.length < 2) return fail("Give it a name of at least 2 characters.");
      if (key.startsWith("custom:")) {
        const board = db.customBoards.find((item) => item.slug === key.slice("custom:".length));
        if (!board) return fail("That added board is already gone.");
        board.name = name;
        board.short = name.replace(/[^a-z0-9]/gi, "").slice(0, 8).toUpperCase() || board.short;
        return ok(db, user.id, `${name} is the new name.${applySwear(user, name)}`);
      }
      setCatalog(db, key, { name });
      return ok(db, user.id, `${name} is the new name.${applySwear(user, name)}`);
    }
    case "hideCatalog": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can remove a board or floor.", 403);
      const key = typeof payload.key === "string" ? payload.key.trim() : "";
      if (!knownCatalogKey(key) || key.startsWith("custom:")) return fail("That board or floor is not on the list.");
      const hidden = payload.hidden !== false;
      setCatalog(db, key, { hidden });
      return ok(db, user.id, hidden ? "Removed from the boards and floors lists." : "It is back on the list.");
    }
    case "setRole": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can change ranks.", 403);
      const target = db.users.find((member) => member.id === clean(payload.id, 40));
      if (!target) return fail("That member is gone.");
      if (target.role === "creator" || target.id === user.id) return fail("The site creator rank stays put.", 403);
      if (target.role === "owner" && user.role !== "creator" && user.role !== "owner") {
        return fail("Only the site creator or an owner can change an owner's rank.", 403);
      }
      const role = clean(payload.role, 20);
      if (role !== "member" && role !== "moderator" && role !== "admin" && role !== "owner" && role !== "co-owner") return fail("Pick a rank.");
      if (role === "owner" && user.role !== "creator" && user.role !== "owner") return fail("Only the site creator or an owner can give the owner rank.", 403);
      target.role = role as Role;
      const named = role === "owner" ? "an owner" : role === "co-owner" ? "a co-owner" : role === "admin" ? "an admin" : role === "moderator" ? "a moderator" : "a member";
      return ok(db, user.id, `${target.username} is now ${named}.`);
    }
    case "requestMemberAction": {
      if (user.role !== "admin") return fail("Only an admin asks the owner for this.", 403);
      const kind = payload.kind === "ban" || payload.kind === "remove" ? payload.kind : "";
      if (!kind) return fail("Pick ban or remove.");
      const target = db.users.find((member) => member.id === clean(payload.id, 40));
      if (!target) return fail("That member is gone.");
      if (hasFullAccess(target.role) || target.id === user.id) return fail("That account stays.", 403);
      const reason = cleanBlock(payload.reason, 400);
      if (reason.length < 8) return fail("Tell the owner why.");
      if (db.memberRequests.some((request) => request.targetId === target.id && request.kind === kind)) {
        return fail("That request is already waiting on the owner.");
      }
      db.memberRequests.push({
        id: nid("req"),
        kind,
        targetId: target.id,
        fromId: user.id,
        reason,
        createdAt: Date.now(),
      });
      return ok(db, user.id, `Asked the owner to ${kind} ${target.username}.`);
    }
    case "resolveMemberRequest": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can decide that.", 403);
      const request = db.memberRequests.find((item) => item.id === clean(payload.id, 40));
      if (!request) return fail("That request is gone.");
      db.memberRequests = db.memberRequests.filter((item) => item.id !== request.id);
      if (payload.allow !== true) return ok(db, user.id, "Request denied.");
      const acted = applyMemberAction(db, request.kind, request.targetId);
      if ("error" in acted) return acted;
      return ok(db, user.id, acted.flash);
    }
    case "ownerMemberAction": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can do that.", 403);
      const kind = payload.kind === "ban" || payload.kind === "remove" || payload.kind === "unban" ? payload.kind : "";
      if (!kind) return fail("Pick ban, unban, or remove.");
      const acted = applyMemberAction(db, kind, clean(payload.id, 40));
      if ("error" in acted) return acted;
      db.memberRequests = db.memberRequests.filter((request) => request.targetId !== clean(payload.id, 40));
      return ok(db, user.id, acted.flash);
    }
    case "adjustPoints": {
      if (user.role !== "owner" && user.role !== "co-owner" && user.role !== "creator") {
        return fail("Only an owner or a co-owner can change points.", 403);
      }
      const target = db.users.find((member) => member.id === clean(payload.id, 40));
      if (!target) return fail("That member is gone.");
      const raw = typeof payload.amount === "number" ? String(payload.amount) : typeof payload.amount === "string" ? payload.amount.trim() : "";
      if (!/^\d+$/.test(raw)) return fail("Enter a whole number of points.");
      const amount = Number(raw);
      if (amount < 1 || amount > 100000) return fail("Enter between 1 and 100000 points.");
      const removing = payload.direction === "remove";
      if (!removing && payload.direction !== "add") return fail("Choose add or remove.");
      if (removing && target.points <= 0) return fail(`${target.username} is already at 0 points.`);
      const taken = removing ? Math.min(amount, target.points) : amount;
      target.points = removing ? target.points - taken : target.points + taken;
      const verb = removing ? "Removed" : "Added";
      const prep = removing ? "from" : "to";
      return ok(db, user.id, `${verb} ${taken} points ${prep} ${target.username}. They now have ${target.points}.`);
    }
    case "warnMember": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can warn a member.", 403);
      const target = db.users.find((member) => member.id === clean(payload.id, 40));
      if (!target) return fail("That member is gone.");
      if (target.id === user.id || hasFullAccess(target.role)) return fail("That account stays.", 403);
      const reason = WARNING_REASONS.find((item) => item.id === clean(payload.reason, 40));
      if (!reason) return fail("Pick the rule they broke.");
      db.warnings.push({
        id: nid("w"),
        userId: target.id,
        reason: reason.label,
        fromId: user.id,
        createdAt: Date.now(),
        seenAt: 0,
      });
      losePoints(target, POINTS.warning);
      return ok(db, user.id, `${target.username} has been warned: ${reason.label}. -${POINTS.warning} points.`);
    }
    case "dismissWarning": {
      const warning = db.warnings.find((item) => item.id === clean(payload.id, 40));
      if (!warning || warning.userId !== user.id) return fail("That warning is gone.");
      warning.seenAt = Date.now();
      return ok(db, user.id, "Warning noted.");
    }
    case "dismissPing": {
      const ping = db.pings.find((item) => item.id === clean(payload.id, 40));
      if (!ping || ping.userId !== user.id) return fail("That ping is gone.");
      ping.seenAt = Date.now();
      return ok(db, user.id, "Ping noted.");
    }
    case "setStreamer": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can change the streamer tag.", 403);
      const target = db.users.find((member) => member.id === clean(payload.id, 40));
      if (!target) return fail("That member is gone.");
      target.streamer = payload.on === true;
      if (!target.streamer && !hasGoldVip(target.badges)) {
        db.livePings = db.livePings.filter((ping) => !(ping.auto && ping.userId === target.id));
      }
      const flash = target.streamer
        ? `${target.username} has the streamer tag. They can post a live link on the streamers floor.`
        : `Streamer tag removed from ${target.username}.`;
      return ok(db, user.id, flash);
    }
    case "setTag": {
      if (!hasFullAccess(user.role)) return fail("Only the site creator, an owner, or a co-owner can change tags.", 403);
      const target = db.users.find((member) => member.id === clean(payload.id, 40));
      if (!target) return fail("That member is gone.");
      const tag = clean(payload.tag, 20);
      const on = payload.on === true;
      if (tag === "streamer") {
        target.streamer = on;
        if (!on && !hasGoldVip(target.badges)) db.livePings = db.livePings.filter((ping) => !(ping.auto && ping.userId === target.id));
        return ok(db, user.id, on ? `${target.username} has the streamer tag. They can post a live link on the streamers floor.` : `Streamer tag removed from ${target.username}.`);
      }
      if (tag === "vip") {
        const badges = target.badges ?? [];
        target.badges = on ? (badges.includes(GOLD_VIP_BADGE) ? badges : [...badges, GOLD_VIP_BADGE]) : badges.filter((id) => id !== GOLD_VIP_BADGE);
        if (!on) db.livePings = db.livePings.filter((ping) => !(ping.auto && ping.userId === target.id));
        const ready = Boolean(target.channels?.twitch);
        const flash = on
          ? ready
            ? `${target.username} has the VIP tag. A live Twitch stream will post on the streamers floor.`
            : `${target.username} has the VIP tag. They have not added a Twitch channel yet.`
          : `VIP tag removed from ${target.username}.`;
        return ok(db, user.id, flash);
      }
      if (tag !== "recruiter" && tag !== "headAdmin" && tag !== "eventOrganiser") return fail("That tag does not exist.");
      target[tag] = on;
      const label = tag === "headAdmin" ? "head admin" : tag === "eventOrganiser" ? "event organiser" : "recruiter";
      return ok(db, user.id, on ? `${target.username} has the ${label} tag.` : `${label[0].toUpperCase()}${label.slice(1)} tag removed from ${target.username}.`);
    }
    case "goLive": {
      const denied = streamerGate(user);
      if (denied) return denied;
      const title = clean(payload.title, 80);
      const rawUrl = typeof payload.url === "string" ? payload.url.trim() : "";
      const url = rawUrl ? safeHttpUrl(rawUrl) : "";
      if (title.length < 3) return fail("Say what you are playing.");
      if (rawUrl && !url) return fail("Stream links need to be a valid URL.");
      const platform = platformFromLive(url) ?? undefined;
      db.livePings.push({ id: nid("live"), userId: user.id, title, url, createdAt: Date.now(), platform });
      const cutoff = Date.now() - MANUAL_LIVE_MS;
      db.livePings = db.livePings.filter((ping) => ping.auto || ping.createdAt >= cutoff);
      const today = dayKey();
      let flash = "You are on the live board.";
      if (user.liveDay !== today) {
        user.liveDay = today;
        user.points += POINTS.live;
        flash = `You are on the live board. +${POINTS.live} points.`;
      }
      return ok(db, user.id, `${flash}${applySwear(user, title)}`);
    }
    case "createTicket": {
      const subject = clean(payload.subject, 80);
      const body = cleanBlock(payload.body, 2000);
      if (subject.length < 4) return fail("Give the ticket a subject.");
      if (body.length < 8) return fail("Say what you need an admin or an owner to know.");
      const openCount = db.tickets.filter((ticket) => ticket.authorId === user.id && ticket.status === "open").length;
      if (openCount >= 3) return fail("You already have three open tickets. Close one, or wait for a reply.");
      const ticket = {
        id: nid("ticket"),
        authorId: user.id,
        subject,
        body,
        status: "open" as const,
        createdAt: Date.now(),
        replies: [],
      };
      db.tickets.push(ticket);
      return ok(db, user.id, `Ticket sent to the admins and owners.${applySwear(user, subject, body)}`, ticket.id);
    }
    case "replyTicket": {
      const ticket = db.tickets.find((item) => item.id === clean(payload.id, 40));
      if (!ticket) return fail("That ticket is gone.");
      if (ticket.status === "closed") return fail("That ticket is closed.");
      if (ticket.authorId !== user.id && !canModerate(user.role)) return fail("That ticket is not yours.", 403);
      const body = cleanBlock(payload.body, 2000);
      if (body.length < 2) return fail("Write a reply.");
      ticket.replies.push({ id: nid("tr"), authorId: user.id, body, createdAt: Date.now() });
      return ok(db, user.id, `Reply posted on the ticket.${applySwear(user, body)}`);
    }
    case "closeTicket": {
      const ticket = db.tickets.find((item) => item.id === clean(payload.id, 40));
      if (!ticket) return fail("That ticket is gone.");
      if (ticket.status === "closed") return ok(db, user.id, "That ticket is already closed.");
      if (ticket.authorId !== user.id && !canModerate(user.role)) return fail("Only an admin or an owner can close someone else's ticket.", 403);
      ticket.status = "closed";
      return ok(db, user.id, "Ticket closed.");
    }
    default:
      return fail("Unknown action.");
  }
}

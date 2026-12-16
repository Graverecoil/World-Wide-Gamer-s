import { channelUrl } from "@/lib/channels";
import { POINTS } from "@/lib/constants";
import { readDb, updateDb } from "@/lib/db";
import { remoteUrlAllowed } from "@/lib/remote";
import type { DB, LivePing, LivePlatform, StreamChannels, User } from "@/lib/types";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const LIVE_HOSTS = ["ivr.fi", "kick.com", "youtube.com", "youtu.be", "tiktok.com"];
type Status = "live" | "offline" | "unknown";

type Check = {
  key: string;
  userId: string;
  platform: LivePlatform;
  field: keyof StreamChannels;
  status: Status;
  title: string;
  url: string;
};

const slot = globalThis as { __wwgLive?: { started?: boolean; running?: boolean } };

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

function decodeText(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function getText(url: string, headers: Record<string, string> = {}) {
  const response = await fetch(url, {
    headers: { "User-Agent": UA, "Accept-Language": "en", ...headers },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  if (!remoteUrlAllowed(response.url, LIVE_HOSTS)) return { ok: false, status: 0, text: "" };
  return { ok: response.ok, status: response.status, text: await response.text() };
}

async function checkTwitch(handle: string): Promise<{ status: Status; title: string }> {
  const response = await getText(`https://api.ivr.fi/v2/twitch/user?login=${encodeURIComponent(handle)}`, {
    Accept: "application/json",
  });
  if (response.status === 404) return { status: "offline", title: "" };
  if (!response.ok) return { status: "unknown", title: "" };
  const data = JSON.parse(response.text) as { stream?: { title?: string } | null }[] | { error?: string };
  if (!Array.isArray(data)) return { status: "unknown", title: "" };
  const user = data[0];
  if (!user) return { status: "offline", title: "" };
  if (!user.stream) return { status: "offline", title: "" };
  const title = user.stream.title?.trim() || "Live on Twitch";
  return { status: "live", title };
}

async function checkKick(handle: string): Promise<{ status: Status; title: string }> {
  const response = await getText(`https://kick.com/api/v2/channels/${encodeURIComponent(handle)}`, {
    Accept: "application/json",
  });
  if (response.status === 404) return { status: "offline", title: "" };
  if (!response.ok) return { status: "unknown", title: "" };
  const data = JSON.parse(response.text) as { livestream?: { session_title?: string; is_live?: boolean } | null };
  const live = data.livestream;
  if (!live || live.is_live === false) return { status: "offline", title: "" };
  return { status: "live", title: live.session_title?.trim() || "Live on Kick" };
}

async function checkYouTube(handle: string): Promise<{ status: Status; title: string; url: string }> {
  const page = handle.startsWith("UC")
    ? `https://www.youtube.com/channel/${handle}/live`
    : `https://www.youtube.com/@${encodeURIComponent(handle)}/live`;
  const response = await getText(page, { Cookie: "SOCS=CAI" });
  if (!response.ok) return { status: "unknown", title: "", url: page };
  if (response.text.includes("consent.youtube.com")) return { status: "unknown", title: "", url: page };
  if (!response.text.includes('"isLiveNow":true')) return { status: "offline", title: "", url: page };
  const title = decodeText(response.text.match(/<meta property="og:title" content="([^"]+)"/)?.[1]?.trim() || "Live on YouTube");
  const video =
    response.text.match(/"videoDetails":\{"videoId":"([a-zA-Z0-9_-]{11})"/)?.[1] ??
    response.text.match(/"videoId":"([a-zA-Z0-9_-]{11})"/)?.[1];
  return {
    status: "live",
    title,
    url: video ? `https://www.youtube.com/watch?v=${video}` : page,
  };
}

async function checkTikTok(handle: string): Promise<{ status: Status; title: string }> {
  const response = await getText(`https://www.tiktok.com/@${encodeURIComponent(handle)}/live`);
  if (!response.ok) return { status: "unknown", title: "" };
  const raw = response.text.match(/<script id="SIGI_STATE" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return { status: "unknown", title: "" };
  const data = JSON.parse(raw) as {
    LiveRoom?: {
      liveRoomStatus?: number;
      liveRoomUserInfo?: { user?: { uniqueId?: string } };
      liveRoom?: { title?: string };
    };
  };
  const room = data.LiveRoom;
  const who = room?.liveRoomUserInfo?.user?.uniqueId?.toLowerCase();
  if (!room || who !== handle.toLowerCase()) return { status: "unknown", title: "" };
  if (room.liveRoomStatus === 2) return { status: "live", title: room.liveRoom?.title?.trim() || "Live on TikTok" };
  if (room.liveRoomStatus === 0 || room.liveRoomStatus === 4) return { status: "offline", title: "" };
  return { status: "unknown", title: "" };
}

async function checkOne(user: User, field: keyof StreamChannels, platform: LivePlatform): Promise<Check> {
  const handle = user.channels[field];
  const base: Check = {
    key: `${user.id}:${platform}`,
    userId: user.id,
    platform,
    field,
    status: "unknown",
    title: "",
    url: channelUrl(field, handle),
  };
  try {
    if (field === "twitch") {
      const result = await checkTwitch(handle);
      return { ...base, status: result.status, title: result.status === "live" ? `Live on Twitch — ${result.title}` : "" };
    }
    if (field === "kick") {
      const result = await checkKick(handle);
      return { ...base, status: result.status, title: result.status === "live" ? `Live on Kick — ${result.title}` : "" };
    }
    if (field === "youtube") {
      const result = await checkYouTube(handle);
      return { ...base, status: result.status, url: result.url || base.url, title: result.status === "live" ? `Live on YouTube — ${result.title}` : "" };
    }
    const result = await checkTikTok(handle);
    return { ...base, status: result.status, title: result.status === "live" ? `Live on TikTok — ${result.title}` : "" };
  } catch {
    return base;
  }
}

async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

function targets(db: DB) {
  const jobs: { user: User; field: keyof StreamChannels; platform: LivePlatform }[] = [];
  for (const user of db.users) {
    if (!user.streamer || !user.channels) continue;
    if (user.channels.twitch) jobs.push({ user, field: "twitch", platform: "Twitch" });
    if (user.channels.kick) jobs.push({ user, field: "kick", platform: "Kick" });
    if (user.channels.youtube) jobs.push({ user, field: "youtube", platform: "YouTube" });
    if (user.channels.tiktok) jobs.push({ user, field: "tiktok", platform: "TikTok" });
  }
  return jobs;
}

function applyLive(db: DB, checks: Check[]) {
  const byKey = new Map(checks.map((check) => [check.key, check]));
  let changed = false;
  const next = db.livePings.filter((ping) => {
    if (!ping.auto || !ping.platform) return true;
    const user = db.users.find((member) => member.id === ping.userId);
    const field = ping.platform.toLowerCase() as keyof StreamChannels;
    const still = user?.streamer && user.channels?.[field];
    if (!still) {
      changed = true;
      return false;
    }
    const check = byKey.get(`${ping.userId}:${ping.platform}`);
    if (!check || check.status === "unknown") return true;
    if (check.status === "offline") {
      changed = true;
      return false;
    }
    return true;
  });
  if (next.length !== db.livePings.length) db.livePings = next;

  for (const check of checks) {
    if (check.status !== "live") continue;
    const title = check.title.slice(0, 140);
    const existing = db.livePings.find((ping) => ping.auto && ping.userId === check.userId && ping.platform === check.platform);
    if (existing) {
      if (existing.title !== title || existing.url !== check.url) {
        existing.title = title;
        existing.url = check.url;
        changed = true;
      }
      continue;
    }
    const ping: LivePing = {
      id: `live_${check.userId}_${check.platform}`,
      userId: check.userId,
      title,
      url: check.url,
      createdAt: Date.now(),
      auto: true,
      platform: check.platform,
    };
    db.livePings.push(ping);
    const user = db.users.find((member) => member.id === check.userId);
    const today = dayKey();
    if (user && user.liveDay !== today) {
      user.liveDay = today;
      user.points += POINTS.live;
    }
    changed = true;
  }
  return changed;
}

export async function syncLivePings() {
  const state = (slot.__wwgLive ??= {});
  if (state.running) return;
  const gate = await updateDb((db) => {
    if (Date.now() - (db.liveCheckedAt ?? 0) < 75_000) return { skipWrite: true, due: false };
    db.liveCheckedAt = Date.now();
    return { ok: true, due: true };
  });
  if (!("due" in gate) || !gate.due) return;
  state.running = true;
  try {
    const jobs = targets(await readDb());
    const checks = await mapPool(jobs, 4, (job) => checkOne(job.user, job.field, job.platform));
    await updateDb((db) => {
      const changed = applyLive(db, checks);
      return changed ? { ok: true } : { skipWrite: true };
    });
  } catch {
    // A platform being down should not take the forum with it.
  } finally {
    state.running = false;
  }
}

export async function ensureLiveWatch() {
  if (process.env.NODE_ENV === "production") return;
  const state = (slot.__wwgLive ??= {});
  if (state.started) return;
  state.started = true;
  void syncLivePings();
  setInterval(() => {
    void syncLivePings();
  }, 75_000);
}

import type { LivePlatform, Thread } from "@/lib/types";

export const LIVE_AREAS: LivePlatform[] = ["Twitch", "TikTok", "Kick", "YouTube"];

export function platformFromLive(url: string | undefined, platform?: string | null): LivePlatform | null {
  if (platform === "Twitch" || platform === "TikTok" || platform === "Kick" || platform === "YouTube") return platform;
  if (!url) return null;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (host === "twitch.tv" || host.endsWith(".twitch.tv")) return "Twitch";
    if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return "TikTok";
    if (host === "kick.com" || host.endsWith(".kick.com")) return "Kick";
    if (host === "youtube.com" || host === "youtu.be" || host.endsWith(".youtube.com") || host.endsWith(".youtu.be")) return "YouTube";
  } catch {
    return null;
  }
  return null;
}

export const MANUAL_LIVE_MS = 3 * 3600_000;

export function visibleLive<T extends { auto?: boolean; createdAt: number }>(pings: T[], now = Date.now()) {
  return pings.filter((ping) => ping.auto || now - ping.createdAt < MANUAL_LIVE_MS).sort((a, b) => b.createdAt - a.createdAt);
}

export function timeAgo(ts: number) {
  const delta = Math.max(0, Date.now() - ts);
  const min = Math.floor(delta / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 14) return `${day}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function memberSince(ts: number) {
  return new Date(ts).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export function lastActive(thread: Thread) {
  return Math.max(thread.createdAt, ...thread.replies.map((reply) => reply.createdAt));
}

export function youtubeId(url: string) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    let id = "";
    if (host === "youtu.be") id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    else if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      id = parsed.searchParams.get("v") ?? "";
      if (!id) {
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") id = parts[1] ?? "";
      }
    }
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) return id;
  } catch {
    return null;
  }
  return null;
}

export function safeHref(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

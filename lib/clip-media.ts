import { safeHttpUrl } from "@/lib/validate";

export type ClipPlatform = "YouTube" | "Twitch" | "Kick" | "TikTok";

export type ClipPlay =
  | { kind: "youtube"; src: string; portrait?: boolean }
  | { kind: "twitch"; embed: string }
  | { kind: "tiktok"; src: string }
  | { kind: "kick-clip"; id: string }
  | { kind: "kick-vod" }
  | { kind: "youtube-clip"; url: string }
  | { kind: "tiktok-short"; url: string };

export type ClipRead = { status: "play"; platform: ClipPlatform; embed: ClipPlay } | { status: "link" } | { status: "unplayable" };

const YT_ID = /^[a-zA-Z0-9_-]{6,20}$/;
const TWITCH_SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]{2,120}$/;
const KICK_CLIP = /^clip_[A-Za-z0-9]{8,40}$/;
const KICK_VOD = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIKTOK_ID = /^\d{8,22}$/;

const HOSTS = new Set([
  "youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "twitch.tv",
  "m.twitch.tv",
  "clips.twitch.tv",
  "player.twitch.tv",
  "kick.com",
  "player.kick.com",
  "tiktok.com",
  "m.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
]);

export function normalizeClipInput(raw: string) {
  let text = raw.trim();
  if (!text) return "";
  if (!/^https?:\/\//i.test(text) && /^[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(text)) {
    text = `https://${text}`;
  }
  return safeHttpUrl(text, 2000);
}

export function clipPostError(url: string) {
  const read = readClip(url);
  if (read.status === "unplayable") {
    return "Paste a video or clip link from YouTube, Twitch, Kick, or TikTok. Channel pages do not play here.";
  }
  return null;
}

export function clipPlatformName(url: string) {
  const read = readClip(url);
  return read.status === "play" ? read.platform : "";
}

export function readClip(input: string): ClipRead {
  const normalized = normalizeClipInput(input);
  if (!normalized) return { status: "unplayable" };
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return { status: "unplayable" };
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (!HOSTS.has(host)) return { status: "link" };
  return parseHost(url, host);
}

function pathParts(url: URL) {
  return url.pathname.split("/").filter(Boolean);
}

function youtubeStart(url: URL) {
  const raw = url.searchParams.get("t") || url.searchParams.get("start") || "";
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    const seconds = Number(raw);
    return seconds > 0 && seconds < 86_400 ? seconds : null;
  }
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw);
  if (!match || raw === "") return null;
  const total = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return total > 0 && total < 86_400 ? total : null;
}

function youtubeEmbed(id: string, start: number | null, portrait = false): ClipRead | null {
  if (!YT_ID.test(id)) return null;
  const src = new URL(`https://www.youtube.com/embed/${id}`);
  if (start) src.searchParams.set("start", String(start));
  return { status: "play", platform: "YouTube", embed: { kind: "youtube", src: src.toString(), portrait } };
}

function twitchClip(slug: string): ClipRead {
  if (!TWITCH_SLUG.test(slug)) return { status: "unplayable" };
  return {
    status: "play",
    platform: "Twitch",
    embed: { kind: "twitch", embed: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(slug)}&autoplay=false` },
  };
}

function twitchVod(id: string, time: string | null): ClipRead {
  if (!/^\d{5,12}$/.test(id)) return { status: "unplayable" };
  const src = new URL("https://player.twitch.tv/");
  src.searchParams.set("video", id);
  src.searchParams.set("autoplay", "false");
  if (time && /^(?:\d+h)?(?:\d+m)?(?:\d+s)?$/.test(time) && time.length > 1) src.searchParams.set("time", time);
  else if (time && /^\d{1,5}$/.test(time) && time !== "0") src.searchParams.set("time", `${time}s`);
  return { status: "play", platform: "Twitch", embed: { kind: "twitch", embed: src.toString() } };
}

function tiktokPlayer(id: string): ClipRead | null {
  if (!TIKTOK_ID.test(id)) return null;
  return { status: "play", platform: "TikTok", embed: { kind: "tiktok", src: `https://www.tiktok.com/player/v1/${id}` } };
}

function parseHost(url: URL, host: string): ClipRead {
  const path = pathParts(url);

  if (host === "youtu.be") {
    return youtubeEmbed(path[0] ?? "", youtubeStart(url)) ?? { status: "unplayable" };
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
    const start = youtubeStart(url);
    const watch = url.searchParams.get("v");
    if (watch) return youtubeEmbed(watch, start) ?? { status: "unplayable" };
    const head = path[0] ?? "";
    if (head === "embed" || head === "live" || head === "v") return youtubeEmbed(path[1] ?? "", start) ?? { status: "unplayable" };
    if (head === "shorts") return youtubeEmbed(path[1] ?? "", start, true) ?? { status: "unplayable" };
    if (head === "clip") {
      const id = path[1] ?? "";
      if (!/^Ug[A-Za-z0-9_-]{8,80}$/.test(id)) return { status: "unplayable" };
      return { status: "play", platform: "YouTube", embed: { kind: "youtube-clip", url: `https://www.youtube.com/clip/${id}` } };
    }
    return { status: "unplayable" };
  }

  if (host === "clips.twitch.tv") {
    if ((path[0] ?? "") === "embed") return twitchClip(url.searchParams.get("clip") ?? "");
    return twitchClip(path[0] ?? "");
  }
  if (host === "player.twitch.tv") {
    const video = url.searchParams.get("video");
    if (video) return twitchVod(video, url.searchParams.get("t") || url.searchParams.get("time"));
    const clip = url.searchParams.get("clip");
    if (clip) return twitchClip(clip);
    return { status: "unplayable" };
  }
  if (host === "twitch.tv" || host === "m.twitch.tv") {
    if (path[0] === "videos" && path[1]) return twitchVod(path[1], url.searchParams.get("t"));
    if (path[1] === "clip" && path[2]) return twitchClip(path[2]);
    if (path[0] === "clip" && path[1]) return twitchClip(path[1]);
    if (path[1] === "v" && path[2]) return twitchVod(path[2], url.searchParams.get("t"));
    return { status: "unplayable" };
  }

  if (host === "kick.com") {
    const clipQuery = url.searchParams.get("clip") ?? "";
    if (KICK_CLIP.test(clipQuery)) return { status: "play", platform: "Kick", embed: { kind: "kick-clip", id: clipQuery } };
    const clipAt = path.findIndex((part) => part === "clips" || part === "clip");
    if (clipAt >= 0 && KICK_CLIP.test(path[clipAt + 1] ?? "")) {
      return { status: "play", platform: "Kick", embed: { kind: "kick-clip", id: path[clipAt + 1] } };
    }
    const videoAt = path.findIndex((part) => part === "videos" || part === "video");
    if (videoAt >= 0 && KICK_VOD.test(path[videoAt + 1] ?? "")) {
      return { status: "play", platform: "Kick", embed: { kind: "kick-vod" } };
    }
    return { status: "unplayable" };
  }
  if (host === "player.kick.com") return { status: "unplayable" };

  if (host === "vm.tiktok.com" || host === "vt.tiktok.com") {
    const code = path[0] ?? "";
    if (!/^[A-Za-z0-9_-]{4,32}$/.test(code)) return { status: "unplayable" };
    return { status: "play", platform: "TikTok", embed: { kind: "tiktok-short", url: `https://${host}/${code}` } };
  }
  if (host === "tiktok.com" || host === "m.tiktok.com") {
    const videoAt = path.indexOf("video");
    if (videoAt >= 0) return tiktokPlayer(path[videoAt + 1] ?? "") ?? { status: "unplayable" };
    if ((path[0] === "player" && path[1] === "v1") || (path[0] === "embed" && path[1] === "v2")) {
      return tiktokPlayer(path[2] ?? "") ?? { status: "unplayable" };
    }
    if (path[0] === "t" && /^[A-Za-z0-9_-]{4,32}$/.test(path[1] ?? "")) {
      return { status: "play", platform: "TikTok", embed: { kind: "tiktok-short", url: `https://www.tiktok.com/t/${path[1]}` } };
    }
    return { status: "unplayable" };
  }

  return { status: "unplayable" };
}

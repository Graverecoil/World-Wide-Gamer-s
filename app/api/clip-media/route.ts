import { readClip } from "@/lib/clip-media";
import { remoteUrlAllowed } from "@/lib/remote";
import { crossSite } from "@/lib/guard";
import { currentUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const TIKTOK_HOSTS = new Set(["tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"]);

type Media = { mode: "iframe" | "hls"; src: string; poster?: string };
type Cached = { expires: number; body: Media | null };

const cache = new Map<string, Cached>();

function remember(key: string, body: Media | null, ttl: number) {
  cache.set(key, { expires: Date.now() + ttl, body });
  return body;
}

function cached(key: string) {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return hit.body;
}

function kickMedia(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:") return "";
    if (host !== "kick.com" && !host.endsWith(".kick.com")) return "";
    return url.toString();
  } catch {
    return "";
  }
}

function youtubeEmbedSrc(html: string) {
  const match = html.match(/src="([^"]+)"/);
  if (!match) return "";
  try {
    const raw = new URL(match[1].replace(/&amp;/g, "&"));
    if (raw.protocol !== "https:") return "";
    if (raw.hostname !== "www.youtube.com" && raw.hostname !== "www.youtube-nocookie.com") return "";
    const parts = raw.pathname.split("/").filter(Boolean);
    if (parts[0] !== "embed" || !/^[A-Za-z0-9_-]{6,64}$/.test(parts[1] ?? "")) return "";
    const clean = new URL(`https://www.youtube.com/embed/${parts[1]}`);
    for (const key of ["start", "end", "clip", "clipt"]) {
      const value = raw.searchParams.get(key);
      if (value && /^[A-Za-z0-9_-]{1,80}$/.test(value)) clean.searchParams.set(key, value);
    }
    return clean.toString();
  } catch {
    return "";
  }
}

async function youtubeClip(pageUrl: string): Promise<Media | null> {
  const endpoint = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(pageUrl)}`;
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
  if (!res.ok || !remoteUrlAllowed(res.url, ["youtube.com", "youtu.be"])) return null;
  const data = (await res.json()) as { html?: unknown };
  const src = typeof data.html === "string" ? youtubeEmbedSrc(data.html) : "";
  return src ? { mode: "iframe", src } : null;
}

async function kickClip(id: string): Promise<Media | null> {
  const res = await fetch(`https://kick.com/api/v2/clips/${encodeURIComponent(id)}`, {
    signal: AbortSignal.timeout(8000),
    headers: { accept: "application/json", "user-agent": UA },
  });
  if (!res.ok || !remoteUrlAllowed(res.url, ["kick.com"])) return null;
  const data = (await res.json()) as { clip?: { video_url?: unknown; clip_url?: unknown; thumbnail_url?: unknown } };
  const src = kickMedia(data.clip?.video_url) || kickMedia(data.clip?.clip_url);
  if (!src) return null;
  const poster = kickMedia(data.clip?.thumbnail_url);
  return poster ? { mode: "hls", src, poster } : { mode: "hls", src };
}

function tiktokIdFromPath(url: URL) {
  const parts = url.pathname.split("/").filter(Boolean);
  const videoAt = parts.indexOf("video");
  if (videoAt >= 0 && /^\d{8,22}$/.test(parts[videoAt + 1] ?? "")) return parts[videoAt + 1];
  if ((parts[0] === "player" && parts[1] === "v1") || (parts[0] === "embed" && parts[1] === "v2")) {
    return /^\d{8,22}$/.test(parts[2] ?? "") ? parts[2] : "";
  }
  return "";
}

async function tiktokShort(start: string): Promise<Media | null> {
  let current = start;
  for (let hop = 0; hop < 5; hop += 1) {
    let url: URL;
    try {
      url = new URL(current);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (!TIKTOK_HOSTS.has(host)) return null;
    const direct = tiktokIdFromPath(url);
    if (direct) return { mode: "iframe", src: `https://www.tiktok.com/player/v1/${direct}` };
    const res = await fetch(url.toString(), {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { "user-agent": UA, accept: "text/html" },
    });
    const location = res.headers.get("location");
    if (location) {
      current = new URL(location, url).toString();
      continue;
    }
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 400_000);
    const found = html.match(/\/video\/(\d{8,22})/);
    return found ? { mode: "iframe", src: `https://www.tiktok.com/player/v1/${found[1]}` } : null;
  }
  return null;
}

export async function GET(request: Request) {
  if (crossSite(request)) return Response.json({ error: "That request was refused." }, { status: 403 });
  const { user } = await currentUser();
  if (!user || user.banned) return Response.json({ error: "Log in first." }, { status: 401 });

  const raw = new URL(request.url).searchParams.get("url") ?? "";
  const read = readClip(raw);
  if (read.status !== "play") return Response.json({ error: "That clip cannot be played here." }, { status: 400 });

  const embed = read.embed;
  let key = "";
  if (embed.kind === "kick-clip") key = `kick:${embed.id}`;
  else if (embed.kind === "youtube-clip") key = `yt:${embed.url}`;
  else if (embed.kind === "tiktok-short") key = `tt:${embed.url}`;
  if (!key) return Response.json({ error: "That clip cannot be played here." }, { status: 400 });

  const hit = cached(key);
  if (hit === null) return Response.json({ error: "That clip cannot be played here." }, { status: 404 });
  if (hit) return Response.json(hit, { headers: { "cache-control": "private, max-age=300" } });

  try {
    let media: Media | null = null;
    if (embed.kind === "kick-clip") media = await kickClip(embed.id);
    else if (embed.kind === "youtube-clip") media = await youtubeClip(embed.url);
    else if (embed.kind === "tiktok-short") media = await tiktokShort(embed.url);
    const saved = remember(key, media, media ? 10 * 60_000 : 30_000);
    if (!saved) return Response.json({ error: "That clip cannot be played here." }, { status: 404 });
    return Response.json(saved, { headers: { "cache-control": "private, max-age=300" } });
  } catch {
    remember(key, null, 30_000);
    return Response.json({ error: "That clip cannot be played here." }, { status: 502 });
  }
}

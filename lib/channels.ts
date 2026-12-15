import type { StreamChannels } from "@/lib/types";

export const EMPTY_CHANNELS: StreamChannels = {
  twitch: "",
  kick: "",
  youtube: "",
  tiktok: "",
};

const HANDLE = /^[A-Za-z0-9._-]{2,40}$/;
const YOUTUBE = /^(?:UC[A-Za-z0-9_-]{20,}|[A-Za-z0-9._-]{2,40})$/;

const LABELS = {
  twitch: "Twitch",
  kick: "Kick",
  youtube: "YouTube",
  tiktok: "TikTok",
} as const;

function fromUrl(platform: keyof StreamChannels, value: string): { value: string } | { error: string } {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { error: `That ${LABELS[platform]} link is not valid.` };
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  if (platform === "twitch") {
    if (host !== "twitch.tv" || !parts[0]) return { error: "Use a twitch.tv channel link." };
    return { value: parts[0] };
  }
  if (platform === "kick") {
    if (host !== "kick.com" || !parts[0]) return { error: "Use a kick.com channel link." };
    return { value: parts[0] };
  }
  if (platform === "tiktok") {
    if (host !== "tiktok.com" && host !== "m.tiktok.com" && host !== "vm.tiktok.com" && host !== "vt.tiktok.com") {
      return { error: "Use a tiktok.com/@name link." };
    }
    if (!parts[0]) return { error: "Use a tiktok.com/@name link." };
    return { value: parts[0].replace(/^@/, "") };
  }
  if (host !== "youtube.com" && host !== "m.youtube.com" && host !== "youtu.be") {
    return { error: "Use a youtube.com channel link." };
  }
  if (parts[0]?.startsWith("@")) return { value: parts[0].slice(1) };
  if ((parts[0] === "channel" || parts[0] === "c" || parts[0] === "user") && parts[1]) return { value: parts[1] };
  if (parts[0]) return { value: parts[0] };
  return { error: "Use a youtube.com channel link." };
}

function one(platform: keyof StreamChannels, raw: unknown): { value: string } | { error: string } {
  if (typeof raw !== "string" || !raw.trim()) return { value: "" };
  let text = raw.trim();
  if (!/^https?:\/\//i.test(text) && /^(www\.)?(twitch\.tv|kick\.com|youtube\.com|youtu\.be|tiktok\.com)\//i.test(text)) {
    text = `https://${text}`;
  }
  if (/^https?:\/\//i.test(text)) {
    const parsed = fromUrl(platform, text);
    if ("error" in parsed) return parsed;
    text = parsed.value;
  }
  text = text.replace(/^@/, "").trim();
  if (!text) return { value: "" };
  const ok = platform === "youtube" ? YOUTUBE.test(text) : HANDLE.test(text);
  if (!ok) return { error: `${LABELS[platform]} names use letters, numbers, dots, dashes, or underscores.` };
  if (platform === "twitch" || platform === "kick") text = text.toLowerCase();
  return { value: text };
}

export function readChannels(input: unknown): { channels: StreamChannels } | { error: string } {
  const source = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const channels = { ...EMPTY_CHANNELS };
  for (const key of Object.keys(EMPTY_CHANNELS) as (keyof StreamChannels)[]) {
    const parsed = one(key, source[key]);
    if ("error" in parsed) return parsed;
    channels[key] = parsed.value;
  }
  return { channels };
}

export function channelUrl(platform: keyof StreamChannels, handle: string) {
  if (platform === "twitch") return `https://www.twitch.tv/${handle}`;
  if (platform === "kick") return `https://kick.com/${handle}`;
  if (platform === "tiktok") return `https://www.tiktok.com/@${handle}/live`;
  if (handle.startsWith("UC")) return `https://www.youtube.com/channel/${handle}/live`;
  return `https://www.youtube.com/@${handle}/live`;
}

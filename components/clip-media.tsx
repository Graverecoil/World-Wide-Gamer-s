"use client";

import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { readClip } from "@/lib/clip-media";
import { safeHref } from "@/lib/format";

function OpenLink({ url, label }: { url: string; label: string }) {
  const href = safeHref(url);
  if (!href) return <p className="muted">Member write-up. No link attached.</p>;
  return (
    <a className="text-link" href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  );
}

function Frame({ src, title, portrait }: { src: string; title: string; portrait?: boolean }) {
  return (
    <div className={portrait ? "embed portrait" : "embed"}>
      <iframe
        src={src}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

function trustedSrc(mode: string, src: string) {
  try {
    const url = new URL(src);
    if (url.protocol !== "https:") return false;
    if (mode === "iframe") {
      return url.hostname === "www.youtube.com" || url.hostname === "www.youtube-nocookie.com" || url.hostname === "www.tiktok.com";
    }
    const host = url.hostname.toLowerCase();
    return mode === "hls" && (host === "kick.com" || host.endsWith(".kick.com"));
  } catch {
    return false;
  }
}

function TwitchFrame({ embed, title }: { embed: string; title: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const parent = window.location.hostname;
    if (!/^[a-z0-9.-]+$/i.test(parent)) return;
    const url = new URL(embed);
    url.searchParams.set("parent", parent);
    setSrc(url.toString());
  }, [embed]);
  if (!src) return <div className="embed" />;
  return <Frame src={src} title={title} />;
}

function HlsVideo({ src, poster, title, pageUrl }: { src: string; poster?: string; title: string; pageUrl: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    setFailed(false);

    const playNative = () => {
      video.src = src;
      video.addEventListener("error", () => setFailed(true), { once: true });
    };

    import("hls.js")
      .then(({ default: HlsLib }) => {
        if (cancelled || !videoRef.current) return;
        if (HlsLib.isSupported()) {
          const player = new HlsLib({ maxBufferLength: 20 });
          hlsRef.current = player;
          player.on(HlsLib.Events.ERROR, (_event, data) => {
            if (data.fatal) setFailed(true);
          });
          player.loadSource(src);
          player.attachMedia(videoRef.current);
          return;
        }
        if (video.canPlayType("application/vnd.apple.mpegurl")) playNative();
        else setFailed(true);
      })
      .catch(() => {
        if (cancelled) return;
        if (video.canPlayType("application/vnd.apple.mpegurl")) playNative();
        else setFailed(true);
      });

    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [src]);

  if (failed) return <OpenLink url={pageUrl} label="Open on Kick" />;
  return (
    <div className="embed">
      <video ref={videoRef} controls playsInline poster={poster || undefined} aria-label={title} />
    </div>
  );
}

function RemoteClip({ url, title, portrait }: { url: string; title: string; portrait?: boolean }) {
  const [media, setMedia] = useState<{ mode: "iframe" | "hls"; src: string; poster?: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setMedia(null);
    setFailed(false);
    fetch(`/api/clip-media?url=${encodeURIComponent(url)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("missing");
        return (await res.json()) as { mode?: unknown; src?: unknown; poster?: unknown };
      })
      .then((body) => {
        if (cancelled) return;
        if ((body.mode !== "iframe" && body.mode !== "hls") || typeof body.src !== "string" || !trustedSrc(body.mode, body.src)) {
          setFailed(true);
          return;
        }
        const poster = typeof body.poster === "string" && body.poster.startsWith("https://") ? body.poster : undefined;
        setMedia({ mode: body.mode, src: body.src, poster });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (failed) return <OpenLink url={url} label="Open clip" />;
  if (!media) return <div className={portrait ? "embed portrait" : "embed"} />;
  if (media.mode === "hls") return <HlsVideo src={media.src} poster={media.poster} title={title} pageUrl={url} />;
  return <Frame src={media.src} title={title} portrait={portrait} />;
}

export function ClipMedia({ url, title }: { url: string; title: string }) {
  if (!url) return <p className="muted">Member write-up. No link attached.</p>;
  const read = readClip(url);
  if (read.status !== "play") return <OpenLink url={url} label="Open clip" />;
  const embed = read.embed;
  if (embed.kind === "youtube") return <Frame src={embed.src} title={title} portrait={embed.portrait} />;
  if (embed.kind === "tiktok") return <Frame src={embed.src} title={title} portrait />;
  if (embed.kind === "twitch") return <TwitchFrame embed={embed.embed} title={title} />;
  if (embed.kind === "kick-vod") {
    return (
      <div className="stack">
        <OpenLink url={url} label="Open on Kick" />
        <p className="muted">Kick plays clips on this page. Full videos open on Kick.</p>
      </div>
    );
  }
  return <RemoteClip url={url} title={title} portrait={embed.kind === "tiktok-short"} />;
}

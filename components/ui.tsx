"use client";

import Link from "next/link";
import { useState } from "react";
import { badgeLabel, hasGoldVip, nameColorValue, shownBadges } from "@/lib/constants";
import { roleLabel, type PublicUser } from "@/lib/types";
import { safeHref } from "@/lib/format";
import { useForum } from "@/components/forum-provider";

export { ClipMedia } from "@/components/clip-media";

export function Loader({ label }: { label: string }) {
  return (
    <div className="loader" role="status">
      <img src="/brand/emblem.png" alt="" />
      <p>{label}</p>
    </div>
  );
}

export function nameColorAttrs(color: string | null | undefined, className = "", second?: string | null, animate?: boolean) {
  const value = nameColorValue(color);
  const tone = nameColorValue(second);
  if (animate && value) {
    return {
      className: `${className} has-name-animate`.trim(),
      style: { "--name-color": value, "--name-color-2": tone && tone !== value ? tone : "#ffffff" } as React.CSSProperties,
    };
  }
  if (value && tone && value !== tone) {
    return {
      className: `${className} has-name-tone`.trim(),
      style: { "--name-color": value, "--name-color-2": tone } as React.CSSProperties,
    };
  }
  if (!value) return { className };
  return {
    className: `${className} has-name-color`.trim(),
    style: { "--name-color": value } as React.CSSProperties,
  };
}

export function PageHead({ kicker, title, lede, titleColor, titleColor2, titleAnimate }: { kicker: string; title: string; lede?: string; titleColor?: string; titleColor2?: string; titleAnimate?: boolean }) {
  return (
    <header className="page-head">
      <p className="kicker">{kicker}</p>
      <h1 {...nameColorAttrs(titleColor, "", titleColor2, titleAnimate)}>{title}</h1>
      {lede ? <p className="lede">{lede}</p> : null}
    </header>
  );
}

export function RankTags({ person }: { person: Pick<PublicUser, "role" | "streamer" | "recruiter" | "headAdmin" | "eventOrganiser" | "vip" | "badges"> }) {
  return (
    <>
      <span className={`pill pill-${person.role}`}>{roleLabel(person.role)}</span>
      {hasGoldVip(person.badges) ? <span className="pill pill-gold-vip">VIP</span> : null}
      {person.vip ? <span className="pill pill-vip">VIP</span> : null}
      {person.headAdmin ? <span className="pill pill-head-admin">Head admin</span> : null}
      {person.recruiter ? <span className="pill pill-recruiter">Recruiter</span> : null}
      {person.eventOrganiser ? <span className="pill pill-event">Event organiser</span> : null}
      {person.streamer ? <span className="pill pill-streamer">Streamer</span> : null}
    </>
  );
}

export function Nameplate({ id }: { id: string }) {
  const { members } = useForum();
  const member = members.find((item) => item.id === id);
  if (!member) return <span className="muted">Former member</span>;
  return (
    <span className="nameplate">
      <span className="avatar" aria-hidden="true">
        <span>{member.username.slice(0, 1).toUpperCase()}</span>
      </span>
      <span className="nameplate-text">
        <strong {...nameColorAttrs(member.nameColor, "", member.nameColor2, member.nameAnimate)}>{member.username}</strong>
        {member.title ? <em>{member.title}</em> : null}
      </span>
      <RankTags person={member} />
      {shownBadges(member.badges).slice(0, 3).map((badge) => (
        <span className="badge" key={badge} title={badgeLabel(badge)}>
          {badgeLabel(badge)}
        </span>
      ))}
    </span>
  );
}

export function BoardCard({
  board,
  href,
  meta,
}: {
  board: { slug: string; name: string; short: string; blurb: string; tone: string; group?: string | null };
  href: string;
  meta?: string;
}) {
  return (
    <Link href={href} className="board-card" data-tone={board.tone}>
      <span className="short">{board.short}</span>
      <strong>{board.name}</strong>
      <p>{board.blurb}</p>
      {meta ? <em>{meta}</em> : null}
    </Link>
  );
}

export function ArtFrame({ image, title }: { image: string; title: string }) {
  if (image.startsWith("preset:")) {
    return (
      <div className={`preset preset-${image.slice(7)}`}>
        <span>{title}</span>
      </div>
    );
  }
  if (image.startsWith("data:image/")) return <img className="art-img" src={image} alt={title} />;
  const href = safeHref(image);
  if (!href) {
    return (
      <div className="preset preset-earth">
        <span>{title}</span>
      </div>
    );
  }
  return <img className="art-img" src={href} alt={title} />;
}

export function RespectButton({ kind, id, likes }: { kind: "art" | "clip"; id: string; likes: string[] }) {
  const { user, act } = useForum();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const mine = !!user && likes.includes(user.id);
  return (
    <span className="respect-wrap">
      <button
        type="button"
        className={mine ? "respect-btn on" : "respect-btn"}
        disabled={pending}
        onClick={async () => {
          setError("");
          setPending(true);
          try {
            await act("respect", { kind, id });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not send respect");
          } finally {
            setPending(false);
          }
        }}
      >
        {mine ? "Respected" : "Respect"} · {likes.length}
      </button>
      {error ? <small className="alert-inline">{error}</small> : null}
    </span>
  );
}

export async function fileToDataUrl(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Use an image file.");
  if (file.size > 700_000) throw new Error("Use an image under 700KB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return `data:${file.type};base64,${btoa(binary)}`;
}

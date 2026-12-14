"use client";

import Link from "next/link";
import { useState } from "react";
import { boardLabel, badgeLabel, shownBadges } from "@/lib/constants";
import { roleLabel } from "@/lib/types";
import { memberSince, timeAgo } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { PageHead, RankTags } from "@/components/ui";

export default function ProfilePage() {
  const { user, threads, artworks, clips, act, customBoards } = useForum();
  const [bio, setBio] = useState(user?.bio ?? "");
  const [twitch, setTwitch] = useState(user?.channels?.twitch ?? "");
  const [kick, setKick] = useState(user?.channels?.kick ?? "");
  const [youtube, setYoutube] = useState(user?.channels?.youtube ?? "");
  const [tiktok, setTiktok] = useState(user?.channels?.tiktok ?? "");
  const [error, setError] = useState("");
  const [channelError, setChannelError] = useState("");
  const [pending, setPending] = useState(false);
  const [channelPending, setChannelPending] = useState(false);
  if (!user) return null;

  const mine = threads.filter((thread) => thread.authorId === user.id).sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="wrap stack">
      <PageHead kicker={roleLabel(user.role)} title={user.username} titleColor={user.nameColor} titleColor2={user.nameColor2} titleAnimate={user.nameAnimate} lede={user.title ? user.title : "No title equipped yet."} />
      <p className="row">
        <RankTags person={user} />
      </p>
      <section className="stats">
        <article className="stat">
          <b>{user.points}</b>
          <span>Points</span>
        </article>
        <article className="stat">
          <b>{mine.length}</b>
          <span>Threads</span>
        </article>
        <article className="stat">
          <b>{artworks.filter((item) => item.authorId === user.id).length}</b>
          <span>Artwork</span>
        </article>
        <article className="stat">
          <b>{clips.filter((item) => item.authorId === user.id).length}</b>
          <span>Clips</span>
        </article>
      </section>
      <section className="split">
        <form
          className="panel panel-pad stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setPending(true);
            try {
              await act("updateProfile", { bio });
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not save");
            } finally {
              setPending(false);
            }
          }}
        >
          <h2>Bio</h2>
          <p className="muted">Joined {memberSince(user.joinedAt)} · {user.email}</p>
          {error ? <p className="alert">{error}</p> : null}
          <textarea className="textarea" maxLength={160} value={bio} onChange={(event) => setBio(event.target.value)} aria-label="Bio" />
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save profile"}
          </button>
        </form>
        <div className="panel panel-pad stack">
          <h2>Badges</h2>
          <div className="row">
            {user.vip ? <span className="pill pill-vip">VIP</span> : null}
            {shownBadges(user.badges).map((badge) => (
              <span key={badge} className="badge">
                {badgeLabel(badge)}
              </span>
            ))}
          </div>
          <Link href="/rewards" className="text-link">
            Spend points in rewards
          </Link>
        </div>
      </section>
      <form
        className="panel panel-pad stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setChannelError("");
          setChannelPending(true);
          try {
            await act("updateProfile", { channels: { twitch, kick, youtube, tiktok } });
          } catch (err) {
            setChannelError(err instanceof Error ? err.message : "Could not save channels");
          } finally {
            setChannelPending(false);
          }
        }}
      >
        <h2>Streaming channels</h2>
        <p className="muted">Leave a platform blank if you do not stream there. These are watched after you have the streamer tag.</p>
        {channelError ? <p className="alert">{channelError}</p> : null}
        <div className="form-grid two">
          <label className="field">
            Twitch
            <input className="input" value={twitch} onChange={(event) => setTwitch(event.target.value)} placeholder="twitch.tv/yourname" autoComplete="off" />
          </label>
          <label className="field">
            Kick
            <input className="input" value={kick} onChange={(event) => setKick(event.target.value)} placeholder="kick.com/yourname" autoComplete="off" />
          </label>
          <label className="field">
            YouTube
            <input className="input" value={youtube} onChange={(event) => setYoutube(event.target.value)} placeholder="youtube.com/@yourname" autoComplete="off" />
          </label>
          <label className="field">
            TikTok
            <input className="input" value={tiktok} onChange={(event) => setTiktok(event.target.value)} placeholder="tiktok.com/@yourname" autoComplete="off" />
          </label>
        </div>
        <button className="btn btn-primary" type="submit" disabled={channelPending}>
          {channelPending ? "Saving…" : "Save channels"}
        </button>
      </form>
      <section className="panel">
        <div className="panel-pad">
          <h2>Your threads</h2>
        </div>
        {mine.length === 0 ? <p className="panel-pad muted">You have not opened a thread yet.</p> : null}
        {mine.map((thread) => (
          <Link key={thread.id} href={`/boards/${thread.board}/${thread.id}`} className="board-row">
            <span>
              {thread.approved === false ? <span className="pin-mark">Pending</span> : null}
              <strong>{thread.title}</strong>
              <small className="muted">{boardLabel(thread.board, customBoards)}</small>
            </span>
            <span className="count">{thread.replies.length} replies</span>
            <span className="muted">{timeAgo(thread.createdAt)}</span>
          </Link>
        ))}
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { hasGoldVip } from "@/lib/constants";
import { LIVE_AREAS, platformFromLive, safeHref, timeAgo, visibleLive } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { Nameplate, PageHead } from "@/components/ui";

export default function StreamersPage() {
  const { user, creators, livePings, act } = useForum();
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const live = visibleLive(livePings);
  const other = live.filter((ping) => !platformFromLive(ping.url, ping.platform));

  return (
    <div className="wrap stack">
      <PageHead
        kicker="Streamers"
        title="Who is on, and when"
        lede="Members with the streamer tag can post a live link here. Members with the VIP tag are posted here automatically when they go live on Twitch. Everyone else can read."
      />
      <div className="row">
        <Link className="btn btn-ghost btn-small" href="/boards/streamers">
          Streamers board
        </Link>
        <Link className="btn btn-ghost btn-small" href="/chat/streamers">
          Streamer lounge
        </Link>
        <Link className="btn btn-ghost btn-small" href="/creators">
          Supported creators
        </Link>
      </div>

      {user?.streamer ? (
        <form
          className="panel panel-pad stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setPending(true);
            try {
              await act("goLive", { title, url });
              setTitle("");
              setUrl("");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not post the ping");
            } finally {
              setPending(false);
            }
          }}
        >
          <h2>I&apos;m live</h2>
          <p className="muted">
            This post is manual. A Twitch, TikTok, Kick, or YouTube link shows in that area below. A VIP tag posts Twitch on its own. A manual ping stays for 3 hours. The first live post each day is worth points.
          </p>
          {error ? <p className="alert">{error}</p> : null}
          <label className="field">
            What are you playing?
            <input className="input" maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          <label className="field">
            Stream link, if you have one
            <input className="input" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://twitch.tv/yourname" />
          </label>
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Posting…" : "Ping the floor"}
          </button>
        </form>
        ) : (
          <section className="panel panel-pad stack">
            <h2>I&apos;m live</h2>
            <p>
              {user && hasGoldVip(user.badges)
                ? "Your VIP tag posts a Twitch stream here when you go live. Add your Twitch channel on your profile. The streamer tag is what lets you post a link by hand."
                : "The streamer tag lets you post a live link here yourself. The VIP tag is gold, and the site creator, an owner, or a co-owner can give it. A VIP member's Twitch stream is posted here when they go live. You can still read who is on."}
            </p>
          </section>
        )}

      <section className="stack">
        <h2>Live streams</h2>
        <div className="live-areas">
          {LIVE_AREAS.map((platform) => {
            const posts = live.filter((ping) => platformFromLive(ping.url, ping.platform) === platform);
            return (
              <section key={platform} className="panel panel-pad stack live-area" data-platform={platform}>
                <h2>{platform}</h2>
                {posts.length === 0 ? <p className="muted">Nobody is live on {platform}.</p> : null}
                {posts.map((ping) => {
                  const href = ping.url ? safeHref(ping.url) : undefined;
                  return (
                    <article key={ping.id} className="live-item">
                      <Nameplate id={ping.userId} />
                      <p>{ping.title}</p>
                      <p className="muted">{timeAgo(ping.createdAt)}</p>
                      {href ? (
                        <a className="text-link" href={href} target="_blank" rel="noreferrer">
                          Open stream
                        </a>
                      ) : null}
                    </article>
                  );
                })}
              </section>
            );
          })}
        </div>
        {other.length > 0 ? (
          <section className="panel panel-pad stack">
            <h2>Other</h2>
            {other.map((ping) => {
              const href = ping.url ? safeHref(ping.url) : undefined;
              return (
                <article key={ping.id} className="live-item">
                  <Nameplate id={ping.userId} />
                  <p>{ping.title}</p>
                  <p className="muted">{timeAgo(ping.createdAt)}</p>
                  {href ? (
                    <a className="text-link" href={href} target="_blank" rel="noreferrer">
                      Open stream
                    </a>
                  ) : null}
                </article>
              );
            })}
          </section>
        ) : null}
      </section>

      <section className="stack">
        <h2>Windows the crew already knows</h2>
        <div className="creator-grid">
          {creators
            .filter((creator) => creator.official)
            .map((creator) => (
              <article key={creator.id} className="creator-card panel panel-pad" data-platform={creator.platform}>
                <span className="pill">{creator.platform}</span>
                <h3>{creator.name}</h3>
                <p className="muted">@{creator.handle} · {creator.focus}</p>
                <p>{creator.schedule}</p>
              </article>
            ))}
        </div>
      </section>
    </div>
  );
}

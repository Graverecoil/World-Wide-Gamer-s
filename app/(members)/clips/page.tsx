"use client";

import { useState } from "react";
import { displayName } from "@/lib/catalog";
import { CLIP_GAMES } from "@/lib/constants";
import { clipPlatformName } from "@/lib/clip-media";
import { timeAgo } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { ClipMedia, Nameplate, PageHead, RespectButton } from "@/components/ui";

export default function ClipsPage() {
  const { clips, act, catalogEdits } = useForum();
  const [title, setTitle] = useState("");
  const [game, setGame] = useState("warzone");
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const reel = [...clips].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="wrap stack">
      <PageHead kicker="Member clips" title="Moments worth keeping" lede="Any member can add a clip. Paste a link from YouTube, Twitch, Kick, or TikTok and it plays on the reel. If the replay is gone, tell the story without a link." />
      <form
        className="panel panel-pad stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setPending(true);
          try {
            await act("addClip", { title, game, url, caption });
            setTitle("");
            setUrl("");
            setCaption("");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not post");
          } finally {
            setPending(false);
          }
        }}
      >
        <h2>Add a clip</h2>
        {error ? <p className="alert">{error}</p> : null}
        <div className="form-grid two">
          <label className="field">
            Title
            <input className="input" maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          <label className="field">
            Game
            <select className="select" value={game} onChange={(event) => setGame(event.target.value)}>
              {CLIP_GAMES.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {displayName(catalogEdits, `board:${item.slug}`, item.name)}
                </option>
              ))}
            </select>
          </label>
          <label className="field full">
            Link
            <input className="input" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="YouTube, Twitch, Kick, or TikTok link" />
          </label>
          <label className="field full">
            What happened
            <textarea className="textarea" maxLength={500} value={caption} onChange={(event) => setCaption(event.target.value)} />
          </label>
        </div>
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Posting…" : "Add to the reel"}
        </button>
      </form>
      <div className="clip-grid">
        {reel.map((clip) => (
          <article key={clip.id} className="clip-card panel panel-pad stack">
            <p className="kicker">
              {[displayName(catalogEdits, `board:${clip.game}`, CLIP_GAMES.find((item) => item.slug === clip.game)?.name ?? clip.game), clipPlatformName(clip.url)].filter(Boolean).join(" · ")}
            </p>
            <h3>{clip.title}</h3>
            <ClipMedia url={clip.url} title={clip.title} />
            {clip.caption ? <p>{clip.caption}</p> : null}
            <Nameplate id={clip.authorId} />
            <div className="spread">
              <span className="muted">{timeAgo(clip.createdAt)}</span>
              <RespectButton kind="clip" id={clip.id} likes={clip.likes} />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { PRESETS } from "@/lib/validate";
import { timeAgo } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { ArtFrame, Nameplate, PageHead, RespectButton, fileToDataUrl } from "@/components/ui";

export default function ArtworkPage() {
  const { artworks, act } = useForum();
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [preset, setPreset] = useState<(typeof PRESETS)[number]>("split");
  const [url, setUrl] = useState("");
  const [fileData, setFileData] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const pieces = [...artworks].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div className="wrap stack">
      <PageHead kicker="Artwork" title="The wall" lede="Post your own piece, a thumbnail study, or one of the community styles. Credit anyone who is not you." />
      <form
        className="panel panel-pad stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setPending(true);
          const image = fileData || url.trim() || `preset:${preset}`;
          try {
            await act("addArtwork", { title, caption, image });
            setTitle("");
            setCaption("");
            setUrl("");
            setFileData("");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not post");
          } finally {
            setPending(false);
          }
        }}
      >
        <h2>Add a piece</h2>
        {error ? <p className="alert">{error}</p> : null}
        <label className="field">
          Title
          <input className="input" maxLength={60} value={title} onChange={(event) => setTitle(event.target.value)} required />
        </label>
        <label className="field">
          Caption
          <textarea className="textarea" maxLength={400} value={caption} onChange={(event) => setCaption(event.target.value)} />
        </label>
        <fieldset className="preset-picker">
          <legend>Community style</legend>
          <div className="row">
            {PRESETS.map((item) => (
              <button key={item} type="button" className={preset === item ? "btn btn-primary btn-small" : "btn btn-ghost btn-small"} onClick={() => setPreset(item)}>
                {item}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="field">
          Or an https image link
          <input className="input" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" />
        </label>
        <label className="field">
          Or upload, under 700KB
          <input
            className="input"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              setError("");
              if (!file) {
                setFileData("");
                return;
              }
              try {
                setFileData(await fileToDataUrl(file));
              } catch (err) {
                setFileData("");
                setError(err instanceof Error ? err.message : "Could not read that file");
              }
            }}
          />
        </label>
        {fileData ? <p className="muted">Upload ready. It will be used instead of the style or link.</p> : null}
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Posting…" : "Hang it up"}
        </button>
      </form>
      <div className="gallery">
        {pieces.map((piece) => (
          <article key={piece.id} className="art-card panel">
            <ArtFrame image={piece.image} title={piece.title} />
            <div className="panel-pad stack">
              <h3>{piece.title}</h3>
              {piece.caption ? <p>{piece.caption}</p> : null}
              <Nameplate id={piece.authorId} />
              <div className="spread">
                <span className="muted">{timeAgo(piece.createdAt)}</span>
                <RespectButton kind="art" id={piece.id} likes={piece.likes} />
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

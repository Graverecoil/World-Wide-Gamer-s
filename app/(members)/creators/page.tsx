"use client";

import { useState } from "react";
import { PLATFORMS } from "@/lib/constants";
import { safeHref, timeAgo } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { canModerate } from "@/lib/types";
import { Nameplate, PageHead } from "@/components/ui";

export default function CreatorsPage() {
  const { user, members, creators, supports, act } = useForum();
  const [streamerId, setStreamerId] = useState("");
  const [message, setMessage] = useState("I supported your stream.");
  const [form, setForm] = useState({ name: "", platform: "Twitch", handle: "", focus: "", blurb: "", schedule: "", link: "" });
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");

  if (!user) return null;

  const ordered = [...creators].sort((a, b) => Number(b.official) - Number(a.official) || b.supportedBy.length - a.supportedBy.length);
  const notes = [...supports].sort((a, b) => b.createdAt - a.createdAt);
  const streamers = members.filter((member) => member.streamer && member.id !== user.id).sort((a, b) => a.username.localeCompare(b.username));
  const streamerName = (id: string) => members.find((member) => member.id === id)?.username ?? creators.find((creator) => creator.id === id)?.name ?? "a streamer";

  return (
    <div className="wrap stack">
      <PageHead
        kicker="Supported stream"
        title="Post a stream you supported"
        lede="Any tag can post which streamer they supported. Pick a member with the streamer tag and say you were there for the live."
      />
      <form
        id="supported-stream"
        className="panel panel-pad stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setPending("tag");
          try {
            await act("tagSupport", { streamerId, message });
            setMessage("I supported your stream.");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not post that support");
          } finally {
            setPending("");
          }
        }}
      >
        <h2>Which streamer</h2>
        <p className="muted">Any tag can post. One post per streamer each day. The first time you post someone, it counts as support.</p>
        {error ? <p className="alert">{error}</p> : null}
        <label className="field">
          Streamer
          <select className="select" value={streamerId} onChange={(event) => setStreamerId(event.target.value)} required>
            <option value="">Choose a streamer</option>
            {streamers.map((member) => (
              <option key={member.id} value={member.id}>
                {member.username}
              </option>
            ))}
          </select>
        </label>
        {streamers.length === 0 ? <p className="muted">No other member has the streamer tag yet.</p> : null}
        <label className="field">
          Message
          <textarea className="textarea" maxLength={240} value={message} onChange={(event) => setMessage(event.target.value)} required />
        </label>
        <button className="btn btn-primary" type="submit" disabled={pending === "tag" || !streamerId}>
          {pending === "tag" ? "Posting…" : "Post support"}
        </button>
      </form>

      <div className="shout-list">
        {notes.length === 0 ? <p className="muted">No supported streams yet. Be the first to say which streamer you were there for.</p> : null}
        {notes.map((note) => {
          return (
            <article key={note.id} className="shout panel panel-pad">
              <p className="kicker">Supported {streamerName(note.creatorId)}</p>
              <p>{note.message}</p>
              <div className="spread">
                <Nameplate id={note.fromId} />
                <span className="muted">{timeAgo(note.createdAt)}</span>
              </div>
              {note.fromId === user.id || canModerate(user.role) ? (
                <button
                  type="button"
                  className="btn btn-danger btn-small"
                  onClick={async () => {
                    if (!window.confirm("Remove this tag?")) return;
                    await act("deleteSupport", { id: note.id });
                  }}
                >
                  Remove
                </button>
              ) : null}
            </article>
          );
        })}
      </div>

      <div className="creator-grid">
        {ordered.map((creator) => {
          const href = creator.link ? safeHref(creator.link) : undefined;
          const latest = notes.find((note) => note.creatorId === creator.id);
          return (
            <article key={creator.id} className="creator-card panel panel-pad stack" data-platform={creator.platform}>
              <div className="spread">
                <span className="pill">{creator.platform}</span>
                <span className="pill">{creator.official ? "Official" : "Nominated"}</span>
              </div>
              <h3>{creator.name}</h3>
              <p className="muted">
                @{creator.handle}
                {creator.focus ? ` · ${creator.focus}` : ""}
              </p>
              <p>{creator.blurb}</p>
              {creator.schedule ? <p className="muted">{creator.schedule}</p> : null}
              {href ? (
                <a className="text-link" href={href} target="_blank" rel="noreferrer">
                  Open their page
                </a>
              ) : null}
              <p className="muted">
                {creator.supportedBy.length} {creator.supportedBy.length === 1 ? "member has" : "members have"} tagged support
              </p>
              {latest ? <p>Latest: {latest.message}</p> : null}
            </article>
          );
        })}
      </div>

      <form
        className="panel panel-pad stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setPending("nominate");
          try {
            await act("nominateCreator", form);
            setForm({ name: "", platform: "Twitch", handle: "", focus: "", blurb: "", schedule: "", link: "" });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not nominate");
          } finally {
            setPending("");
          }
        }}
      >
        <h2>Nominate a creator</h2>
        <p className="muted">Three nominations each. Tell the crew why this person belongs on the list members can tag.</p>
        <div className="form-grid two">
          <label className="field">
            Name
            <input className="input" maxLength={32} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          </label>
          <label className="field">
            Platform
            <select className="select" value={form.platform} onChange={(event) => setForm({ ...form, platform: event.target.value })}>
              {PLATFORMS.map((platform) => (
                <option key={platform}>{platform}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Handle
            <input className="input" maxLength={32} value={form.handle} onChange={(event) => setForm({ ...form, handle: event.target.value })} required />
          </label>
          <label className="field">
            Focus
            <input className="input" maxLength={40} value={form.focus} onChange={(event) => setForm({ ...form, focus: event.target.value })} placeholder="Warzone, Fortnite…" />
          </label>
          <label className="field full">
            Why the crew should back them
            <textarea className="textarea" maxLength={240} value={form.blurb} onChange={(event) => setForm({ ...form, blurb: event.target.value })} required />
          </label>
          <label className="field">
            Schedule
            <input className="input" maxLength={60} value={form.schedule} onChange={(event) => setForm({ ...form, schedule: event.target.value })} />
          </label>
          <label className="field">
            Link
            <input className="input" value={form.link} onChange={(event) => setForm({ ...form, link: event.target.value })} placeholder="https://" />
          </label>
        </div>
        <button className="btn btn-primary" type="submit" disabled={pending === "nominate"}>
          {pending === "nominate" ? "Sending…" : "Nominate"}
        </button>
      </form>
    </div>
  );
}

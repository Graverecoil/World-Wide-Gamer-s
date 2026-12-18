"use client";

import Link from "next/link";
import { useState } from "react";
import { timeAgo } from "@/lib/format";
import { creatorIsUser } from "@/lib/people";
import { useForum } from "@/components/forum-provider";
import { Nameplate, PageHead } from "@/components/ui";

export default function AppreciationPage() {
  const { user, members, creators, supports, appreciations, act } = useForum();
  const [toName, setToName] = useState("");
  const [message, setMessage] = useState("Thank you for supporting the stream.");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const notes = [...appreciations].sort((a, b) => b.createdAt - a.createdAt);

  if (!user) return null;

  const streamer = user.streamer;
  const mine = creators.find((creator) => creatorIsUser(creator, user));
  const supporterIds = new Set(supports.filter((note) => note.creatorId === user.id).map((note) => note.fromId));
  for (const id of mine?.supportedBy ?? []) supporterIds.add(id);
  const choices = members
    .filter((member) => member.id !== user.id && supporterIds.has(member.id))
    .sort((a, b) => a.username.localeCompare(b.username));

  return (
    <div className="wrap stack">
      <PageHead
        kicker="Appreciation"
        title="Thank a member for the support"
        lede="Members with the streamer tag thank the people who supported their live stream. Everyone else can read the wall."
      />
      {streamer ? (
        <form
          className="panel panel-pad stack"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setPending(true);
            try {
              await act("appreciate", { toName, message });
              setToName("");
              setMessage("Thank you for supporting the stream.");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not send thanks");
            } finally {
              setPending(false);
            }
          }}
        >
          <h2>Tag a member</h2>
          <p className="muted">You are posting as {user.username}. Thank a member who supported your live stream.</p>
          {choices.length === 0 ? <p className="muted">Nobody has posted support for your stream yet.</p> : null}
          {error ? <p className="alert">{error}</p> : null}
          <label className="field">
            Member
            <select className="select" value={toName} onChange={(event) => setToName(event.target.value)} required>
              <option value="">Choose a member</option>
              {choices.map((member) => (
                <option key={member.id} value={member.username}>
                  {member.username}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Thanks
            <textarea className="textarea" maxLength={280} value={message} onChange={(event) => setMessage(event.target.value)} required />
          </label>
          <button className="btn btn-primary" type="submit" disabled={pending || !toName}>
            {pending ? "Sending…" : "Send thanks"}
          </button>
        </form>
      ) : (
        <section className="panel panel-pad stack">
          <h2>Streamer tag posts the thanks</h2>
          <p>
            This wall is for a member with the streamer tag to thank the people who supported their live stream. The site creator, an owner, or a co-owner gives that tag.
          </p>
          <Link href="/creators" className="text-link">
            Supported stream
          </Link>
        </section>
      )}
      <div className="shout-list">
        {notes.length === 0 ? <p className="muted">No thanks posted yet.</p> : null}
        {notes.map((note) => (
          <article key={note.id} className="shout panel panel-pad">
            <p className="kicker">Thanked {note.toName}</p>
            <p>{note.message}</p>
            <div className="spread">
              <Nameplate id={note.fromId} />
              <span className="muted">{timeAgo(note.createdAt)}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

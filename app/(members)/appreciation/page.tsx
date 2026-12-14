"use client";

import Link from "next/link";
import { useState } from "react";
import { timeAgo } from "@/lib/format";
import { creatorIsUser, isStreamer } from "@/lib/people";
import { useForum } from "@/components/forum-provider";
import { Nameplate, PageHead } from "@/components/ui";

export default function AppreciationPage() {
  const { user, members, creators, appreciations, act } = useForum();
  const [toName, setToName] = useState("");
  const [message, setMessage] = useState("Thank you for supporting the stream.");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const notes = [...appreciations].sort((a, b) => b.createdAt - a.createdAt);

  if (!user) return null;

  const streamer = isStreamer(creators, user);
  const mine = creators.find((creator) => creatorIsUser(creator, user));
  const supporterIds = new Set(mine?.supportedBy ?? []);
  const choices = members
    .filter((member) => member.id !== user.id)
    .sort((a, b) => Number(supporterIds.has(b.id)) - Number(supporterIds.has(a.id)) || a.username.localeCompare(b.username));

  return (
    <div className="wrap stack">
      <PageHead
        kicker="Appreciation"
        title="Thank a member for the support"
        lede="Streamers tag a member here and say they are thankful. Members read the wall. They do not post on it."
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
          <p className="muted">
            You are posting as {user.username}
            {mine ? `, listed as ${mine.name}` : ""}. Thank the person who supported you.
          </p>
          {error ? <p className="alert">{error}</p> : null}
          <label className="field">
            Member
            <select className="select" value={toName} onChange={(event) => setToName(event.target.value)} required>
              <option value="">Choose a member</option>
              {choices.map((member) => (
                <option key={member.id} value={member.username}>
                  {member.username}
                  {supporterIds.has(member.id) ? " · supported you" : ""}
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
          <h2>Streamers post the thanks</h2>
          <p>
            This wall is for a streamer to tag a member and say thank you for the support. Your username needs to match a creator on the supported list before the form opens.
          </p>
          <Link href="/creators" className="text-link">
            Supported creators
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

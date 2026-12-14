"use client";

import { useState } from "react";
import { timeAgo } from "@/lib/format";
import { canModerate } from "@/lib/types";
import { useForum } from "@/components/forum-provider";
import { Nameplate, PageHead } from "@/components/ui";

export default function TicketsPage() {
  const { user, tickets, act } = useForum();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  if (!user) return null;

  const staff = canModerate(user.role);
  const ordered = [...tickets].sort((a, b) => Number(a.status === "closed") - Number(b.status === "closed") || b.createdAt - a.createdAt);

  return (
    <div className="wrap stack">
      <PageHead
        kicker="Tickets"
        title="A word with admins and owners"
        lede={
          staff
            ? "Members open a ticket when they need you. You can reply and close it. Other members cannot read someone else's ticket."
            : "Open a ticket when you need a word with an admin or an owner. Only you and those ranks can read it."
        }
      />
      <form
        className="panel panel-pad stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setPending("create");
          try {
            await act("createTicket", { subject, body });
            setSubject("");
            setBody("");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not open the ticket");
          } finally {
            setPending("");
          }
        }}
      >
        <h2>Create a ticket</h2>
        {error ? <p className="alert">{error}</p> : null}
        <label className="field">
          Subject
          <input className="input" maxLength={80} value={subject} onChange={(event) => setSubject(event.target.value)} required />
        </label>
        <label className="field">
          What do you need to say?
          <textarea className="textarea" maxLength={2000} value={body} onChange={(event) => setBody(event.target.value)} required />
        </label>
        <button className="btn btn-primary" type="submit" disabled={pending === "create"}>
          {pending === "create" ? "Sending…" : "Send ticket"}
        </button>
      </form>
      <section className="stack">
        <h2>{staff ? "Tickets" : "Your tickets"}</h2>
        {ordered.length === 0 ? <p className="muted">No tickets yet.</p> : null}
        {ordered.map((ticket) => {
          const mine = ticket.authorId === user.id;
          const open = ticket.status === "open";
          return (
            <article key={ticket.id} className="panel panel-pad stack">
              <p className="kicker">{open ? "Open" : "Closed"} · {timeAgo(ticket.createdAt)}</p>
              <h3>{ticket.subject}</h3>
              <Nameplate id={ticket.authorId} />
              <p className="post-body">{ticket.body}</p>
              {ticket.replies.map((note) => (
                <div key={note.id} className="bubble">
                  <Nameplate id={note.authorId} />
                  <p className="post-body">{note.body}</p>
                  <small className="muted">{timeAgo(note.createdAt)}</small>
                </div>
              ))}
              {open ? (
                <form
                  className="stack"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setPending(ticket.id);
                    try {
                      await act("replyTicket", { id: ticket.id, body: reply[ticket.id] ?? "" });
                      setReply((current) => ({ ...current, [ticket.id]: "" }));
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not reply");
                    } finally {
                      setPending("");
                    }
                  }}
                >
                  <label className="field">
                    Reply
                    <textarea
                      className="textarea"
                      maxLength={2000}
                      value={reply[ticket.id] ?? ""}
                      onChange={(event) => setReply((current) => ({ ...current, [ticket.id]: event.target.value }))}
                    />
                  </label>
                  <div className="row">
                    <button className="btn btn-primary btn-small" type="submit" disabled={pending === ticket.id}>
                      {pending === ticket.id ? "Posting…" : "Reply"}
                    </button>
                    {mine || staff ? (
                      <button
                        className="btn btn-ghost btn-small"
                        type="button"
                        onClick={() => {
                          if (!window.confirm("Close this ticket?")) return;
                          void act("closeTicket", { id: ticket.id });
                        }}
                      >
                        Close ticket
                      </button>
                    ) : null}
                  </div>
                </form>
              ) : null}
            </article>
          );
        })}
      </section>
    </div>
  );
}

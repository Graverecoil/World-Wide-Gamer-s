"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { roomBySlug, ROOMS } from "@/lib/constants";
import { canModerate, canStaffChat, hasFullAccess, type ChatMessage, type MentionPing } from "@/lib/types";
import { timeAgo } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { Nameplate } from "@/components/ui";
import { MentionText } from "@/components/mention-text";

export function ChatFrame({ active }: { active?: string }) {
  const { user, messages, pings, act, refresh } = useForum();
  const room = active ? roomBySlug(active) : null;
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [codOpen, setCodOpen] = useState<boolean | null>(null);
  const [fresh, setFresh] = useState<ChatMessage[] | null>(null);
  const [optimistic, setOptimistic] = useState<ChatMessage[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const staffLocked = !!room?.staffOnly && !canStaffChat(user);
  const ownersLocked = !!room?.ownersOnly && !hasFullAccess(user?.role);
  const locked = staffLocked || ownersLocked;
  const stored = room && !locked ? messages.filter((message) => message.room === room.slug) : [];
  const incoming = fresh ?? stored;
  const visible = room && !locked
    ? [...incoming, ...optimistic.filter((item) => !incoming.some((message) => message.authorId === item.authorId && message.body === item.body))].sort((a, b) => a.createdAt - b.createdAt)
    : [];

  useEffect(() => {
    setFresh(null);
    setOptimistic([]);
  }, [active]);

  useEffect(() => {
    if (!room || locked) return;
    let cancel = false;
    let running = false;
    const pull = async () => {
      if (running) return;
      running = true;
      try {
        const response = await fetch(`/api/chat?room=${encodeURIComponent(room.slug)}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { messages?: ChatMessage[]; pings?: MentionPing[] };
        if (cancel || !Array.isArray(data.messages)) return;
        setFresh(data.messages);
        setOptimistic((current) => current.filter((item) => !data.messages?.some((message) => message.authorId === item.authorId && message.body === item.body)));
        if (Array.isArray(data.pings) && data.pings.some((ping) => !pings.some((item) => item.id === ping.id))) void refresh();
      } catch {
        // Keep the messages already on screen.
      } finally {
        running = false;
      }
    };
    void pull();
    const timer = window.setInterval(() => void pull(), 1000);
    return () => {
      cancel = true;
      window.clearInterval(timer);
    };
  }, [room, locked, pings, refresh]);

  useEffect(() => {
    const el = scroller.current;
    if (!el || !stick.current) return;
    el.scrollTop = el.scrollHeight;
  }, [visible.length, active]);

  if (!user) return null;

  const codRooms = ROOMS.filter((item) => item.group === "cod");
  const codHere = codRooms.some((item) => item.slug === active);
  const showCod = codOpen === null ? codHere : codOpen;
  const roomLink = (item: (typeof ROOMS)[number]) => {
    const staffClosed = item.staffOnly && !canStaffChat(user);
    const ownersClosed = item.ownersOnly && !hasFullAccess(user.role);
    const streamerRoom = item.slug === "streamers";
    return (
      <Link key={item.slug} href={`/chat/${item.slug}`} className={item.slug === active ? "room-link active" : "room-link"}>
        <strong>{item.name}</strong>
        <small>{ownersClosed ? "Owners" : staffClosed ? "Tagged staff" : streamerRoom && !hasFullAccess(user.role) ? "Streamer tag" : "Text"}</small>
      </Link>
    );
  };

  return (
    <div className="chat-layout">
      <aside className="room-list panel">
        <p className="nav-label">Text only</p>
        {ROOMS.filter((item) => item.slug === "general" || item.slug === "lfg").map(roomLink)}
        <button
          type="button"
          className={codHere ? "room-link nav-parent active" : "room-link nav-parent"}
          aria-expanded={showCod}
          onClick={() => setCodOpen((value) => (value === null ? !codHere : !value))}
        >
          <strong>Call of Duty</strong>
          <small>{showCod ? "Hide text rooms" : "Warzone, Rebirth, Multiplayer, BO7"}</small>
        </button>
        {showCod ? <div className="nav-drop">{codRooms.map(roomLink)}</div> : null}
        {ROOMS.filter((item) => item.group !== "cod" && item.slug !== "general" && item.slug !== "lfg").map(roomLink)}
      </aside>
      <section className="chat-main panel">
        {!room ? (
          <div className="panel-pad">
            <p className="kicker">Text only</p>
            <h1>{active ? "That room is not on the map" : "Pick a room"}</h1>
            <p className="lede">Chat rooms are typed messages. Call of Duty opens into Warzone, Rebirth, Multiplayer, and BO7. There is no microphone in here.</p>
          </div>
        ) : locked ? (
          <div className="panel-pad lock-panel">
            <p className="kicker">{ownersLocked ? "Owners only" : "Staff only"}</p>
            <h1>{room.name}</h1>
            <p>
              {ownersLocked
                ? "Owners chat is for owners, co-owners, and the site creator. The conversation stays inside."
                : "Staff chat is open to every tag except members. A member tag on its own stays outside."}
            </p>
            <Link href="/rules" className="text-link">
              Read the staff rule
            </Link>
          </div>
        ) : (
          <>
            <header className="chat-head">
              <div>
                <p className="kicker">Text only</p>
                <h1>{room.name}</h1>
                <p className="muted">{room.blurb}</p>
              </div>
              <span className="pill">{new Set(visible.map((message) => message.authorId)).size} in the room</span>
            </header>
            <div
              className="messages"
              ref={scroller}
              onScroll={() => {
                const el = scroller.current;
                if (!el) return;
                stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
              }}
            >
              {visible.length === 0 ? <p className="muted empty-copy">The room is quiet. Say what you are playing.</p> : null}
              {visible.map((message) => (
                <article key={message.id} className="bubble">
                  <div className="spread">
                    <Nameplate id={message.authorId} />
                    <div className="bubble-meta">
                      <span className="muted">{timeAgo(message.createdAt)}</span>
                      {(message.authorId === user.id || canModerate(user.role)) && !message.id.startsWith("local-") ? (
                        <button
                          type="button"
                          className="bubble-remove"
                          onClick={async () => {
                            if (!window.confirm("Remove this message?")) return;
                            await act("deleteMessage", { id: message.id });
                            setFresh((current) => (current ? current.filter((item) => item.id !== message.id) : current));
                          }}
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p className="post-body"><MentionText text={message.body} /></p>
                </article>
              ))}
            </div>
            {room.slug === "streamers" && !user.streamer && !hasFullAccess(user.role) ? (
              <p className="composer-bar muted">The streamer tag is required to post in this room. You can still read it. Staff give that tag from Staff ops.</p>
            ) : (
            <form
              className="composer-bar"
              onSubmit={async (event) => {
                event.preventDefault();
                const text = body.trim();
                if (!text || pending) return;
                const draft: ChatMessage = { id: `local-${Date.now()}`, room: room.slug, authorId: user.id, body: text, createdAt: Date.now() };
                setError("");
                setPending(true);
                setOptimistic((current) => [...current, draft]);
                setBody("");
                stick.current = true;
                try {
                  const response = await fetch("/api/chat", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ room: room.slug, body: text }),
                  });
                  const data = (await response.json()) as { error?: string; message?: ChatMessage };
                  if (!response.ok || !data.message) throw new Error(data.error || "Could not send");
                  setFresh((current) => {
                    const base = current ?? stored;
                    if (base.some((message) => message.id === data.message?.id)) return base;
                    return [...base, data.message as ChatMessage];
                  });
                  setOptimistic((current) => current.filter((item) => item.id !== draft.id));
                  void refresh();
                } catch (err) {
                  setOptimistic((current) => current.filter((item) => item.id !== draft.id));
                  setBody(text);
                  setError(err instanceof Error ? err.message : "Could not send");
                } finally {
                  setPending(false);
                }
              }}
            >
              <input
                className="input"
                value={body}
                maxLength={400}
                placeholder={`Message ${room.name}. Tag with @(name)`}
                onChange={(event) => setBody(event.target.value)}
                aria-label="Message"
              />
              <button className="btn btn-primary" type="submit" disabled={pending || !body.trim()}>
                Send
              </button>
              {error ? <p className="alert full-row">{error}</p> : null}
            </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}

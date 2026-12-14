"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { voiceBySlug, voiceGroups, voiceLabel, voiceTitle } from "@/lib/constants";
import { useForum } from "@/components/forum-provider";
import { canModerate, hasFullAccess } from "@/lib/types";
import { VoiceSession } from "@/components/voice-session";
import { nameColorAttrs } from "@/components/ui";

type Seat = { userId: string; room: string; muted: boolean };
type VoicePayload = { error?: string; names?: Record<string, string>; seats?: Seat[]; staffVoice?: number; ownersVoice?: number; signals?: { fromId: string; data: { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit } }[] };

async function voicePost(body: Record<string, unknown>) {
  const response = await fetch("/api/voice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as VoicePayload;
  if (!response.ok) throw new Error(data.error || "Voice request failed");
  return data;
}

export function VoiceFrame({ active }: { active?: string }) {
  const { user, members } = useForum();
  const room = active ? voiceBySlug(active) : null;
  const [seats, setSeats] = useState<Seat[]>([]);
  const [staffVoice, setStaffVoice] = useState(0);
  const [ownersVoice, setOwnersVoice] = useState(0);
  const [joined, setJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState<string[]>([]);
  const [micNote, setMicNote] = useState("");
  const [canTalk, setCanTalk] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState("");
  const [savingName, setSavingName] = useState(false);
  const sessionRef = useRef<VoiceSession | null>(null);
  const joinedRef = useRef(false);
  const mutedRef = useRef(false);
  const activeRef = useRef(active ?? "");

  useEffect(() => {
    activeRef.current = active ?? "";
    joinedRef.current = false;
    mutedRef.current = false;
    setJoined(false);
    setMuted(false);
    setSpeaking([]);
    setMicNote("");
    setCanTalk(false);
    setError("");
    setRenaming(false);
    setDraft("");
    return () => {
      const was = joinedRef.current;
      sessionRef.current?.stop();
      sessionRef.current = null;
      if (was) {
        void fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "leave" }),
          keepalive: true,
        });
      }
    };
  }, [active]);

  useEffect(() => {
    if (!user) return;
    let cancel = false;
    const tick = async () => {
      try {
        const take = joinedRef.current ? "1" : "0";
        const response = await fetch(`/api/voice?take=${take}`, { cache: "no-store" });
        if (!response.ok || cancel) return;
        const data = (await response.json()) as VoicePayload;
        if (cancel) return;
        setSeats(data.seats ?? []);
        setStaffVoice(data.staffVoice ?? 0);
        setOwnersVoice(data.ownersVoice ?? 0);
        setNames(data.names ?? {});
        const session = sessionRef.current;
        if (!joinedRef.current || !session || !activeRef.current) return;
        const peerIds = (data.seats ?? []).filter((seat) => seat.room === activeRef.current).map((seat) => seat.userId);
        session.sync(peerIds);
        for (const signal of data.signals ?? []) await session.accept(signal.fromId, signal.data);
      } catch {
        // The next poll retries. A missed tick should not kick anyone.
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 1000);
    return () => {
      cancel = true;
      window.clearInterval(timer);
    };
  }, [user]);

  useEffect(() => {
    if (!joined) return;
    const beat = () => {
      void voicePost({ op: "beat", muted: mutedRef.current }).catch(() => undefined);
    };
    const onHide = () => {
      void fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "leave" }),
        keepalive: true,
      });
    };
    const timer = window.setInterval(beat, 4000);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onHide);
    };
  }, [joined]);

  if (!user) return null;

  const staffLocked = !!room?.staffOnly && !canModerate(user.role);
  const ownersLocked = !!room?.ownersOnly && !hasFullAccess(user.role);
  const locked = staffLocked || ownersLocked;
  const here = room ? seats.filter((seat) => seat.room === room.slug) : [];
  const nameOf = (id: string) => members.find((member) => member.id === id)?.username ?? "Member";
  const canRename = hasFullAccess(user.role);

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    if (!room || !canRename) return;
    setError("");
    setSavingName(true);
    try {
      const data = await voicePost({ op: "rename", room: room.slug, name: draft });
      setNames(data.names ?? {});
      setRenaming(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename");
    } finally {
      setSavingName(false);
    }
  }

  async function join() {
    if (!user || !room || locked) return;
    setError("");
    setPending(true);
    setMicNote("");
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setMicNote("Microphone is off. You can still listen when someone else joins.");
    }
    const session = new VoiceSession(
      user.id,
      async (toId, data) => {
        await voicePost({ op: "signal", toId, data });
      },
      (ids) => setSpeaking(ids),
    );
    session.attachLocal(stream);
    sessionRef.current = session;
    const slug = room.slug;
    try {
      await voicePost({ op: "join", room: slug, muted: !stream });
      if (activeRef.current !== slug) {
        session.stop();
        sessionRef.current = null;
        await voicePost({ op: "leave" });
        return;
      }
      joinedRef.current = true;
      mutedRef.current = !stream;
      setCanTalk(!!stream);
      setMuted(!stream);
      setJoined(true);
    } catch (err) {
      session.stop();
      sessionRef.current = null;
      joinedRef.current = false;
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setPending(false);
    }
  }

  async function leave() {
    joinedRef.current = false;
    sessionRef.current?.stop();
    sessionRef.current = null;
    setJoined(false);
    setMuted(false);
    mutedRef.current = false;
    setSpeaking([]);
    try {
      await voicePost({ op: "leave" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not leave");
    }
  }

  return (
    <div className="chat-layout voice-layout">
      <aside className="room-list panel">
        <p className="nav-label">Voice</p>
        {voiceGroups().map((group) => (
          <div key={group.name} className="voice-group">
            <p className="voice-label">{group.name}</p>
            {group.rooms.map((item) => {
              const staffClosed = item.staffOnly && !canModerate(user.role);
              const ownersClosed = item.ownersOnly && !hasFullAccess(user.role);
              const closed = staffClosed || ownersClosed;
              const people = closed ? [] : seats.filter((seat) => seat.room === item.slug);
              const label = ownersClosed
                ? ownersVoice > 0
                  ? `${ownersVoice} in channel · Owners`
                  : "Owners only"
                : staffClosed
                  ? staffVoice > 0
                    ? `${staffVoice} in channel · Staff only`
                    : "Staff only"
                  : people.length
                    ? people.map((seat) => nameOf(seat.userId)).join(", ")
                    : "Empty";
              return (
                <Link key={item.slug} href={`/voice/${item.slug}`} className={item.slug === active ? "room-link active" : "room-link"}>
                  <strong>
                    {voiceLabel(item, names)}
                    {people.length ? <span className="room-count"> {people.length}</span> : null}
                  </strong>
                  <small>{label}</small>
                </Link>
              );
            })}
          </div>
        ))}
      </aside>
      <section className="chat-main panel">
        {!room ? (
          <div className="panel-pad stack">
            <p className="kicker">Voice chat</p>
            <h1>Pick a channel</h1>
            <p className="lede">
              Call of Duty BO7, Rebirth, Warzone, GTA VI, and Fortnite each have three voice channels. Members Chitchat is the open hangout. Staff Voice is for owners and admins. Owners Voice is for owners, co-owners, and the site creator.
            </p>
          </div>
        ) : locked ? (
          <div className="panel-pad lock-panel">
            <p className="kicker">{ownersLocked ? "Owners only" : "Staff only"}</p>
            <h1>{voiceLabel(room, names)}</h1>
            <p>
              {ownersLocked
                ? "Owners Voice is for owners, co-owners, and the site creator. The call stays inside."
                : "Staff Voice is for owners and admins. Members and moderators can see the door. The call stays inside."}
            </p>
            <Link href="/rules" className="text-link">
              Read the staff rule
            </Link>
          </div>
        ) : (
          <div className="voice-stage">
            <header className="chat-head">
              <div>
                <p className="kicker">Voice channel</p>
                <h1>{voiceTitle(room, names)}</h1>
                <p className="muted">{room.blurb}</p>
                {canRename ? (
                  renaming ? (
                    <form className="voice-rename" onSubmit={(event) => void saveName(event)}>
                      <label className="field">
                        Channel name
                        <input
                          className="input"
                          value={draft}
                          maxLength={32}
                          autoFocus
                          onChange={(event) => setDraft(event.target.value)}
                        />
                      </label>
                      <p className="muted hint">Clear the name to restore {room.name}.</p>
                      <div className="row">
                        <button type="submit" className="btn btn-primary btn-small" disabled={savingName}>
                          {savingName ? "Saving…" : "Save name"}
                        </button>
                        <button type="button" className="btn btn-ghost btn-small" onClick={() => setRenaming(false)} disabled={savingName}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => {
                        setDraft(voiceLabel(room, names));
                        setRenaming(true);
                        setError("");
                      }}
                    >
                      Rename
                    </button>
                  )
                ) : null}
              </div>
              <span className="pill">{here.length} in channel</span>
            </header>
            {error ? <p className="alert">{error}</p> : null}
            {micNote ? <p className="muted">{micNote}</p> : null}
            <div className="voice-grid">
              {here.length === 0 ? <p className="muted">Nobody is in this channel yet.</p> : null}
              {here.map((seat) => (
                <article key={seat.userId} className={speaking.includes(seat.userId) ? "voice-person speaking" : "voice-person"}>
                  <span className="avatar" aria-hidden="true">
                    <span>{nameOf(seat.userId).slice(0, 1).toUpperCase()}</span>
                  </span>
                  <strong {...nameColorAttrs(members.find((member) => member.id === seat.userId)?.nameColor, "", members.find((member) => member.id === seat.userId)?.nameColor2, members.find((member) => member.id === seat.userId)?.nameAnimate)}>{nameOf(seat.userId)}</strong>
                  <span className="muted">{seat.muted ? "Mic off" : speaking.includes(seat.userId) ? "Talking" : "Mic on"}</span>
                </article>
              ))}
            </div>
            <div className="row">
              {joined ? (
                <>
                  {canTalk ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => {
                        const next = !muted;
                        mutedRef.current = next;
                        setMuted(next);
                        sessionRef.current?.setMuted(next);
                        void voicePost({ op: "beat", muted: next }).catch(() => undefined);
                      }}
                    >
                      {muted ? "Unmute" : "Mute"}
                    </button>
                  ) : null}
                  <button type="button" className="btn btn-danger" onClick={() => void leave()}>
                    Leave
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary" onClick={() => void join()} disabled={pending}>
                  {pending ? "Joining…" : "Join voice"}
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

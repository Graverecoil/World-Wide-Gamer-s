"use client";

import Link from "next/link";
import { displayName, isHidden } from "@/lib/catalog";
import { boardLabel, BOARDS } from "@/lib/constants";
import { lastActive, timeAgo, visibleLive } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { BoardCard, Nameplate, nameColorAttrs } from "@/components/ui";

export default function LoungePage() {
  const { user, members, threads, messages, artworks, clips, appreciations, supports, creators, livePings, customBoards, catalogEdits } = useForum();
  if (!user) return null;

  const latest = [...threads].sort((a, b) => lastActive(b) - lastActive(a)).slice(0, 6);
  const live = visibleLive(livePings);
  const shouts = [...appreciations].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  const tags = [...supports].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  const freshArt = [...artworks].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);

  return (
    <div className="wrap stack">
      <section className="stack">
        <img className="hero-banner" src="/brand/banner.png" alt="Welcome to World Wide Gamers Community. Game, Stream, Connect, Grow Together." />
        <div className="panel panel-pad">
          <p className="kicker">Signed in</p>
          <h1>
            Welcome back, <span {...nameColorAttrs(user.nameColor, "", user.nameColor2, user.nameAnimate)}>{user.username}</span>
          </h1>
          <p className="lede">Pick a board, jump in a room, or spend the points you have earned.</p>
        </div>
      </section>

      <section className="stats">
        <article className="stat">
          <b>{members.length}</b>
          <span>Members</span>
        </article>
        <article className="stat">
          <b>{threads.length}</b>
          <span>Threads</span>
        </article>
        <article className="stat">
          <b>{messages.length}</b>
          <span>Chat lines</span>
        </article>
        <article className="stat">
          <b>{user.points}</b>
          <span>Your points</span>
        </article>
      </section>

      <section className="stack">
        <div className="spread">
          <h2>Bulletin boards</h2>
          <Link href="/boards/bulletin" className="text-link">
            Community bulletin
          </Link>
        </div>
        <div className="board-grid">
          {BOARDS.filter((board) => board.group !== "tech" && !isHidden(catalogEdits, `board:${board.slug}`) && !(board.group === "cod" && isHidden(catalogEdits, "group:cod"))).map((board) => {
            const count = threads.filter((thread) => thread.board === board.slug).length;
            const named = { ...board, name: displayName(catalogEdits, `board:${board.slug}`, board.name) };
            return <BoardCard key={board.slug} board={named} href={`/boards/${board.slug}`} meta={`${count} thread${count === 1 ? "" : "s"}`} />;
          })}
          {customBoards.filter((board) => board.place === "board").map((board) => {
            const count = threads.filter((thread) => thread.board === board.slug).length;
            return <BoardCard key={board.slug} board={{ ...board, group: null }} href={`/boards/${board.slug}`} meta={`${count} thread${count === 1 ? "" : "s"}`} />;
          })}
        </div>
      </section>

      {customBoards.some((board) => board.place === "floor") ? (
        <section className="stack">
          <h2>Added floors</h2>
          <div className="board-grid">
            {customBoards.filter((board) => board.place === "floor").map((board) => {
              const count = threads.filter((thread) => thread.board === board.slug).length;
              return <BoardCard key={board.slug} board={{ ...board, group: null }} href={`/boards/${board.slug}`} meta={`${count} thread${count === 1 ? "" : "s"}`} />;
            })}
          </div>
        </section>
      ) : null}

      {!isHidden(catalogEdits, "group:tech") && BOARDS.some((board) => board.group === "tech" && !isHidden(catalogEdits, `board:${board.slug}`)) ? (
      <section className="stack">
        <h2>{displayName(catalogEdits, "group:tech", "Tech help")}</h2>
        <div className="board-grid">
          {BOARDS.filter((board) => board.group === "tech" && !isHidden(catalogEdits, `board:${board.slug}`)).map((board) => {
            const count = threads.filter((thread) => thread.board === board.slug).length;
            const named = { ...board, name: displayName(catalogEdits, `board:${board.slug}`, board.name) };
            return <BoardCard key={board.slug} board={named} href={`/boards/${board.slug}`} meta={`${count} thread${count === 1 ? "" : "s"}`} />;
          })}
        </div>
      </section>
      ) : null}

      <section className="split">
        <div className="panel">
          <div className="panel-pad">
            <h2>Latest on the boards</h2>
          </div>
          {latest.map((thread) => (
            <Link key={thread.id} href={`/boards/${thread.board}/${thread.id}`} className="board-row">
              <span>
                {thread.approved === false ? <span className="pin-mark">Pending</span> : null}
                <strong>{thread.title}</strong>
                <small className="muted">{boardLabel(thread.board, customBoards, catalogEdits)}</small>
              </span>
              <span className="count">{thread.replies.length} replies</span>
              <span className="muted">{timeAgo(lastActive(thread))}</span>
            </Link>
          ))}
        </div>
        <div className="stack">
          <div className="panel panel-pad stack">
            <div className="spread">
              <h2>Live now</h2>
              <Link href="/streamers" className="text-link">
                Streamers
              </Link>
            </div>
            {live.length === 0 ? <p className="muted">Nobody is live right now.</p> : null}
            {live.map((ping) => (
              <p key={ping.id}>
                <Nameplate id={ping.userId} /> <span className="muted">{ping.title}</span>
              </p>
            ))}
          </div>
          <div className="panel panel-pad stack">
            <div className="spread">
              <h2>Thanks from streamers</h2>
              <Link href="/appreciation" className="text-link">
                Wall
              </Link>
            </div>
            {shouts.length === 0 ? <p className="muted">No thanks posted yet.</p> : null}
            {shouts.map((note) => (
              <p key={note.id}>
                <strong>{note.toName}</strong>
                <span className="muted"> — {note.message}</span>
              </p>
            ))}
            <div className="spread">
              <h2>Supported a stream</h2>
              <Link href="/creators" className="text-link">
                Supported stream
              </Link>
            </div>
            {tags.length === 0 ? <p className="muted">No support tags yet.</p> : null}
            {tags.map((note) => (
              <p key={note.id}>
                <strong>{members.find((member) => member.id === note.creatorId)?.username ?? creators.find((creator) => creator.id === note.creatorId)?.name ?? "A streamer"}</strong>
                <span className="muted"> — {note.message}</span>
              </p>
            ))}
          </div>
        </div>
      </section>

      <section className="split">
        <Link href="/artwork" className="panel panel-pad">
          <h2>Artwork</h2>
          <p className="muted">{freshArt.length ? `Newest: ${freshArt[0].title}` : "The wall is waiting."} · {artworks.length} pieces</p>
        </Link>
        <Link href="/clips" className="panel panel-pad">
          <h2>Video clips</h2>
          <p className="muted">{clips.length} member clip{clips.length === 1 ? "" : "s"} on the reel.</p>
        </Link>
        <Link href="/rewards" className="panel panel-pad">
          <h2>Rewards</h2>
          <p className="muted">{user.points} points to spend on badges and titles.</p>
        </Link>
        <Link href="/chat/general" className="panel panel-pad">
          <h2>Global lobby</h2>
          <p className="muted">Jump into chat if the boards can wait.</p>
        </Link>
        <Link href="/voice" className="panel panel-pad">
          <h2>Voice chat</h2>
          <p className="muted">BO7, Rebirth, Warzone, GTA VI, and Fortnite, three channels each.</p>
        </Link>
      </section>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { resolveBoard } from "@/lib/constants";
import { canModerate, hasFullAccess } from "@/lib/types";
import { lastActive, timeAgo } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { PageHead, nameColorAttrs } from "@/components/ui";
import { MentionField } from "@/components/mention-field";

export default function BoardPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params.slug ?? "");
  const { user, threads, members, act, customBoards, catalogEdits } = useForum();
  const board = resolveBoard(slug, customBoards, catalogEdits);
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  if (!board) {
    return (
      <div className="wrap panel panel-pad">
        <h1>That board is not on the map</h1>
        <Link href="/lounge">Back to the lounge</Link>
      </div>
    );
  }

  const staffBoard = board.slug === "bulletin";
  const eventsBoard = board.slug === "events";
  const streamersBoard = board.slug === "streamers";
  const canPost = hasFullAccess(user?.role)
    ? true
    : staffBoard
      ? canModerate(user?.role)
      : streamersBoard
        ? Boolean(user?.streamer) || user?.role !== "member"
        : eventsBoard
          ? canModerate(user?.role) || Boolean(user?.eventOrganiser)
          : true;
  const needsApproval = !canModerate(user?.role) && !(streamersBoard && user?.streamer) && !(eventsBoard && user?.eventOrganiser);

  const list = threads
    .filter((thread) => thread.board === board.slug)
    .filter((thread) => `${thread.title} ${thread.body}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || lastActive(b) - lastActive(a));

  return (
    <div className="wrap stack">
      <PageHead
        kicker={eventsBoard ? "Events" : "place" in board && board.place === "floor" ? "Floor" : board.group === "tech" ? "Tech help" : "Bulletin board"}
        title={board.name}
        lede={board.blurb}
      />
      {canPost ? (
      <form
        className="panel panel-pad stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setPending(true);
          try {
            const { createdId } = await act("createThread", { board: board.slug, title, body });
            if (createdId) router.push(`/boards/${board.slug}/${createdId}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not post");
          } finally {
            setPending(false);
          }
        }}
      >
        <h2>New thread</h2>
        {error ? <p className="alert">{error}</p> : null}
        <label className="field">
          Title
          <MentionField value={title} onChange={setTitle} maxLength={80} required ariaLabel="Thread title" />
        </label>
        <label className="field">
          Post
          <MentionField value={body} onChange={setBody} maxLength={2000} multiline required ariaLabel="Thread post" />
        </label>
        <p className="muted">Type @ and pick a member to ping them.</p>
        {needsApproval ? <p className="muted">An owner, co-owner, or admin approves this before the crew can see it.</p> : null}
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Posting…" : needsApproval ? "Send for approval" : "Post to the board"}
        </button>
      </form>
      ) : (
        <section className="panel panel-pad">
          <p>
            {streamersBoard
              ? "Members cannot start a thread here. Streamers can. You can still read every thread and reply."
              : eventsBoard
                ? "Event organisers start the threads here. You can still read every thread and reply."
                : "The community bulletin is a staff area. You can still read every thread and reply."}
          </p>
        </section>
      )}

      <div className="panel">
        <div className="panel-pad spread">
          <h2>{list.length} thread{list.length === 1 ? "" : "s"}</h2>
          <input className="input search" placeholder="Search this board" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search this board" />
        </div>
        {list.length === 0 ? (
          <p className="panel-pad muted">{canPost ? "Nothing on this board yet. Open the first thread." : "Nothing on this board yet."}</p>
        ) : null}
        {list.map((thread) => {
          const author = members.find((member) => member.id === thread.authorId);
          const lastReply = thread.replies[thread.replies.length - 1];
          const lastAuthor = members.find((member) => member.id === (lastReply?.authorId ?? thread.authorId));
          return (
            <Link key={thread.id} href={`/boards/${board.slug}/${thread.id}`} className="board-row">
              <span>
                {thread.approved === false ? <span className="pin-mark">Pending</span> : null}
                {thread.pinned ? <span className="pin-mark">Pinned</span> : null}
                <strong>{thread.title}</strong>
                <small className="snippet">{thread.body}</small>
              </span>
              <span className="count">
                {thread.replies.length} replies
                <small {...nameColorAttrs(author?.nameColor, author?.nameColor ? "" : "muted", author?.nameColor2, author?.nameAnimate)}>{author?.username}</small>
              </span>
              <span className="muted">
                {timeAgo(lastActive(thread))}
                <small {...nameColorAttrs(lastAuthor?.nameColor, "", lastAuthor?.nameColor2, lastAuthor?.nameAnimate)}>{lastAuthor?.username}</small>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { resolveBoard } from "@/lib/constants";
import { canModerate, hasFullAccess } from "@/lib/types";
import { timeAgo } from "@/lib/format";
import { useForum } from "@/components/forum-provider";
import { Nameplate } from "@/components/ui";
import { MentionText } from "@/components/mention-text";

export default function ThreadPage() {
  const params = useParams<{ slug: string; threadId: string }>();
  const slug = String(params.slug ?? "");
  const threadId = String(params.threadId ?? "");
  const { user, threads, act, customBoards, catalogEdits } = useForum();
  const board = resolveBoard(slug, customBoards, catalogEdits);
  const router = useRouter();
  const thread = threads.find((item) => item.id === threadId && item.board === slug);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [editingThread, setEditingThread] = useState(false);
  const [threadTitle, setThreadTitle] = useState("");
  const [threadBody, setThreadBody] = useState("");
  const [editingReply, setEditingReply] = useState("");
  const [replyDraft, setReplyDraft] = useState("");

  if (!board || !thread || !user) {
    return (
      <div className="wrap panel panel-pad stack">
        <h1>That thread is gone</h1>
        <Link href={board ? `/boards/${board.slug}` : "/lounge"}>Back</Link>
      </div>
    );
  }

  return (
    <div className="wrap stack">
      <p className="kicker">
        <Link href={`/boards/${board.slug}`}>{board.name}</Link>
      </p>
      <article className="panel panel-pad stack post">
        <div className="spread">
          <h1>{thread.title}</h1>
          {thread.approved === false ? <span className="pin-mark">Pending</span> : null}
          {thread.pinned ? <span className="pin-mark">Pinned</span> : null}
        </div>
        <div className="spread">
          <Nameplate id={thread.authorId} />
          <span className="muted">{timeAgo(thread.createdAt)}</span>
        </div>
        {editingThread ? (
          <form
            className="stack"
            onSubmit={async (event) => {
              event.preventDefault();
              setError("");
              try {
                await act("editThread", { id: thread.id, title: threadTitle, body: threadBody });
                setEditingThread(false);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not edit");
              }
            }}
          >
            <input className="input" maxLength={80} value={threadTitle} onChange={(event) => setThreadTitle(event.target.value)} required aria-label="Thread title" />
            <textarea className="textarea" maxLength={2000} value={threadBody} onChange={(event) => setThreadBody(event.target.value)} required aria-label="Thread post" />
            <div className="row">
              <button className="btn btn-primary btn-small" type="submit">Save</button>
              <button className="btn btn-ghost btn-small" type="button" onClick={() => setEditingThread(false)}>Cancel</button>
            </div>
          </form>
        ) : (
          <p className="post-body"><MentionText text={thread.body} /></p>
        )}
        {error ? <p className="alert">{error}</p> : null}
        {thread.approved === false ? <p className="muted">Waiting for an owner, a co-owner, or an admin. The crew cannot see it yet.</p> : null}
        <div className="row">
          {canModerate(user.role) && thread.approved === false ? (
            <button
              type="button"
              className="btn btn-primary btn-small"
              onClick={async () => {
                setError("");
                try {
                  await act("approveThread", { id: thread.id });
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not approve");
                }
              }}
            >
              Approve
            </button>
          ) : null}
          {hasFullAccess(user.role) ? (
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={async () => {
                setError("");
                try {
                  await act("pinThread", { id: thread.id });
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not pin");
                }
              }}
            >
              {thread.pinned ? "Unpin" : "Pin"}
            </button>
          ) : null}
          {canModerate(user.role) || user.id === thread.authorId ? (
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => {
                setThreadTitle(thread.title);
                setThreadBody(thread.body);
                setEditingThread(true);
              }}
            >
              Edit
            </button>
          ) : null}
          {canModerate(user.role) || user.id === thread.authorId ? (
            <button
              type="button"
              className="btn btn-danger btn-small"
              onClick={async () => {
                if (!window.confirm("Remove this thread?")) return;
                await act("deleteThread", { id: thread.id });
                router.push(`/boards/${board.slug}`);
              }}
            >
              Remove thread
            </button>
          ) : null}
        </div>
      </article>

      <section className="stack">
        <h2>{thread.replies.length} replies</h2>
        {thread.replies.map((reply) => (
          <article key={reply.id} className="panel panel-pad stack">
            <div className="spread">
              <Nameplate id={reply.authorId} />
              <span className="muted">{timeAgo(reply.createdAt)}</span>
            </div>
            {editingReply === reply.id ? (
              <form
                className="stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  setError("");
                  try {
                    await act("editReply", { threadId: thread.id, replyId: reply.id, body: replyDraft });
                    setEditingReply("");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not edit");
                  }
                }}
              >
                <textarea className="textarea" maxLength={2000} value={replyDraft} onChange={(event) => setReplyDraft(event.target.value)} required aria-label="Reply" />
                <div className="row">
                  <button className="btn btn-primary btn-small" type="submit">Save</button>
                  <button className="btn btn-ghost btn-small" type="button" onClick={() => setEditingReply("")}>Cancel</button>
                </div>
              </form>
            ) : (
              <p className="post-body"><MentionText text={reply.body} /></p>
            )}
            {canModerate(user.role) || user.id === reply.authorId ? (
              <div className="row">
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => {
                    setEditingReply(reply.id);
                    setReplyDraft(reply.body);
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-small"
                  onClick={async () => {
                    setError("");
                    try {
                      await act("deleteReply", { threadId: thread.id, replyId: reply.id });
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not remove the reply");
                    }
                  }}
                >
                  Remove reply
                </button>
              </div>
            ) : null}
          </article>
        ))}
      </section>

      {thread.approved === false && !hasFullAccess(user?.role) ? (
        <section className="panel panel-pad">
          <p>Replies open after this thread is approved.</p>
        </section>
      ) : (
      <form
        className="panel panel-pad stack"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setPending(true);
          try {
            await act("reply", { threadId: thread.id, body });
            setBody("");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not reply");
          } finally {
            setPending(false);
          }
        }}
      >
        <h2>Reply</h2>
        {error ? <p className="alert">{error}</p> : null}
        <p className="muted">Tag a member with @(name) to ping them.</p>
        <textarea className="textarea" maxLength={2000} value={body} onChange={(event) => setBody(event.target.value)} required aria-label="Reply" />
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Sending…" : "Post reply"}
        </button>
      </form>
      )}
    </div>
  );
}

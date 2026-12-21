"use client";

import Link from "next/link";
import { useState } from "react";
import { displayName, FLOOR_ITEMS, GROUP_ITEMS, isHidden } from "@/lib/catalog";
import { boardLabel, BOARDS, hasGoldVip, WARNING_REASONS } from "@/lib/constants";
import { lastActive, timeAgo } from "@/lib/format";
import { canModerate, canStaffChat, hasFullAccess, isStaff, roleLabel } from "@/lib/types";
import { useForum } from "@/components/forum-provider";
import { PageHead, RankTags, nameColorAttrs } from "@/components/ui";

function PointAdjust({
  memberId,
  username,
  act,
}: {
  memberId: string;
  username: string;
  act: (type: string, payload?: Record<string, unknown>) => Promise<{ createdId?: string }>;
}) {
  const [amount, setAmount] = useState("10");
  const [pending, setPending] = useState(false);

  async function run(direction: "add" | "remove") {
    setPending(true);
    try {
      await act("adjustPoints", { id: memberId, amount, direction });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not update points");
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="row">
      <input
        className="input points-input"
        inputMode="numeric"
        aria-label={`Points to change for ${username}`}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <button type="button" className="btn btn-primary btn-small" disabled={pending} onClick={() => void run("add")}>
        Add
      </button>
      <button type="button" className="btn btn-ghost btn-small" disabled={pending} onClick={() => void run("remove")}>
        Remove
      </button>
    </span>
  );
}

function CatalogName({
  itemKey,
  label,
  kind,
  name,
  hidden,
  act,
  onRemove,
}: {
  itemKey: string;
  label: string;
  kind: string;
  name: string;
  hidden?: boolean;
  act: (type: string, payload?: Record<string, unknown>) => Promise<unknown>;
  onRemove?: () => void;
}) {
  const [value, setValue] = useState(name);
  const [pending, setPending] = useState(false);

  async function save() {
    setPending(true);
    try {
      await act("renameCatalog", { key: itemKey, name: value });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not rename that");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="spread">
      <span>
        <strong>{label}</strong>
        <small className="muted">{kind}{hidden ? " · hidden" : ""}</small>
      </span>
      <span className="row">
        <input className="input" style={{ width: "12rem" }} aria-label={`Name for ${label}`} maxLength={40} value={value} onChange={(event) => setValue(event.target.value)} />
        <button type="button" className="btn btn-primary btn-small" disabled={pending || value.trim().length < 2} onClick={() => void save()}>
          Rename
        </button>
        {onRemove ? (
          <button type="button" className="btn btn-danger btn-small" onClick={onRemove}>
            Remove
          </button>
        ) : (
          <button
            type="button"
            className={hidden ? "btn btn-ghost btn-small" : "btn btn-danger btn-small"}
            disabled={pending}
            onClick={() => {
              if (!hidden && !window.confirm(`Remove ${label} from the lists? Existing threads stay put.`)) return;
              void act("hideCatalog", { key: itemKey, hidden: !hidden });
            }}
          >
            {hidden ? "Restore" : "Remove"}
          </button>
        )}
      </span>
    </div>
  );
}

export default function StaffPage() {
  const { user, members, threads, memberRequests, customBoards, catalogEdits, onlineCount, act } = useForum();
  const [boardName, setBoardName] = useState("");
  const [boardBlurb, setBoardBlurb] = useState("");
  const [boardPlace, setBoardPlace] = useState<"board" | "floor">("board");
  const [boardError, setBoardError] = useState("");
  const [boardPending, setBoardPending] = useState(false);
  const [warningReason, setWarningReason] = useState<Record<string, string>>({});
  if (!user) return null;

  if (!isStaff(user.role)) {
    return (
      <div className="wrap">
        <div className="panel panel-pad lock-panel stack">
          <p className="kicker">Locked</p>
          <h1>Staff ops</h1>
          <p>
            {canStaffChat(user)
              ? "Staff ops is for owners, admins, and moderators. Your tag opens staff chat. Pins and removals stay on this floor."
              : "This floor is for owners, admins, and moderators. Members can see the door. Pins, removals, and staff chat stay on the other side."}
          </p>
          <Link href="/rules" className="text-link">
            Read how staff work
          </Link>
        </div>
      </div>
    );
  }

  const recent = threads.filter((thread) => thread.approved !== false).sort((a, b) => lastActive(b) - lastActive(a)).slice(0, 12);
  const roster = [...members].sort((a, b) => b.points - a.points);
  const demoIds = new Set(["night", "north", "nova", "harbor", "lina", "vice", "kite", "rookie"]);
  const hasDemo = members.some((member) => demoIds.has(member.id));

  return (
    <div className="wrap stack">
      <PageHead
        kicker={roleLabel(user.role)}
        title="Keep the floor readable"
        lede={
          hasFullAccess(user.role)
            ? user.role === "creator"
              ? "You are the site creator. You have full permissions, and you choose who gets the Owner rank. Owner has full permissions too."
              : "You have full permissions. Pin posts, edit or remove them, set ranks and tags, add or remove points, and decide bans."
            : user.role === "admin"
              ? "You can edit and remove threads and comments. Banning or removing a member waits for the owner."
              : "You can use staff chat. Editing, removing, and bans stay with the owner and admins."
        }
      />
      <div className="stats">
        <div className="stat">
          <b>{onlineCount}</b>
          <span>{onlineCount === 1 ? "member online" : "members online"}</span>
        </div>
      </div>
      <p className="muted">Online means the member has been active on the site in the last two minutes.</p>
      {hasDemo ? (
        <p className="alert">
          Demo accounts are still in this local database. Do not copy this data folder to Netlify. The live database starts empty, and the first page creates your Site Creator account.
        </p>
      ) : null}
      <div className="row">
        <Link href="/chat/staff" className="btn btn-primary">
          Open staff chat
        </Link>
        {canModerate(user.role) ? (
          <Link href="/tickets" className="btn btn-ghost">
            Member tickets
          </Link>
        ) : null}
      </div>
      {hasFullAccess(user.role) ? (
        <section className="panel panel-pad stack">
          <h2>Add a board or floor</h2>
          <p className="muted">A board joins the boards list. A floor joins the floors list. Members can read both and start threads on them. Those threads wait for approval.</p>
          <form
            className="stack"
            onSubmit={async (event) => {
              event.preventDefault();
              setBoardError("");
              setBoardPending(true);
              try {
                await act("addBoard", { name: boardName, blurb: boardBlurb, place: boardPlace });
                setBoardName("");
                setBoardBlurb("");
              } catch (err) {
                setBoardError(err instanceof Error ? err.message : "Could not add that");
              } finally {
                setBoardPending(false);
              }
            }}
          >
            {boardError ? <p className="alert">{boardError}</p> : null}
            <label className="field">
              Name
              <input className="input" maxLength={40} value={boardName} onChange={(event) => setBoardName(event.target.value)} required />
            </label>
            <label className="field">
              Description
              <textarea className="textarea" maxLength={180} value={boardBlurb} onChange={(event) => setBoardBlurb(event.target.value)} required />
            </label>
            <label className="field">
              Where it goes
              <select className="select" value={boardPlace} onChange={(event) => setBoardPlace(event.target.value === "floor" ? "floor" : "board")}>
                <option value="board">Board</option>
                <option value="floor">Floor</option>
              </select>
            </label>
            <button className="btn btn-primary" type="submit" disabled={boardPending}>
              {boardPending ? "Adding…" : boardPlace === "floor" ? "Add floor" : "Add board"}
            </button>
          </form>
          <div className="stack">
            <h3>Boards and floors</h3>
            <p className="muted">Rename any board or floor. Remove hides a built-in one from the lists. Restore puts it back. Added boards and floors are deleted, after their threads are gone.</p>
            {GROUP_ITEMS.map((item) => (
              <CatalogName
                key={item.key}
                itemKey={item.key}
                label={displayName(catalogEdits, item.key, item.name)}
                kind="Group"
                name={displayName(catalogEdits, item.key, item.name)}
                hidden={isHidden(catalogEdits, item.key)}
                act={act}
              />
            ))}
            {BOARDS.map((board) => (
              <CatalogName
                key={`board:${board.slug}`}
                itemKey={`board:${board.slug}`}
                label={displayName(catalogEdits, `board:${board.slug}`, board.name)}
                kind={board.group === "tech" ? "Tech board" : board.slug === "events" ? "Floor" : "Board"}
                name={displayName(catalogEdits, `board:${board.slug}`, board.name)}
                hidden={isHidden(catalogEdits, `board:${board.slug}`)}
                act={act}
              />
            ))}
            {FLOOR_ITEMS.map((item) => (
              <CatalogName
                key={item.key}
                itemKey={item.key}
                label={displayName(catalogEdits, item.key, item.name)}
                kind="Floor"
                name={displayName(catalogEdits, item.key, item.name)}
                hidden={isHidden(catalogEdits, item.key)}
                act={act}
              />
            ))}
            {customBoards.map((board) => (
              <CatalogName
                key={`custom:${board.slug}`}
                itemKey={`custom:${board.slug}`}
                label={board.name}
                kind={board.place === "floor" ? "Added floor" : "Added board"}
                name={board.name}
                act={act}
                onRemove={() => {
                  if (!window.confirm(`Remove ${board.name}?`)) return;
                  void act("removeBoard", { slug: board.slug }).catch((err: unknown) => {
                    window.alert(err instanceof Error ? err.message : "Could not remove that");
                  });
                }}
              />
            ))}
          </div>
        </section>
      ) : null}
      {canModerate(user.role) && threads.some((thread) => thread.approved === false) ? (
        <section className="panel">
          <div className="panel-pad">
            <h2>Waiting for approval</h2>
          </div>
          {threads.filter((thread) => thread.approved === false).map((thread) => (
            <div key={thread.id} className="board-row staff-row">
              <span>
                <span className="pin-mark">Pending</span>
                <Link href={`/boards/${thread.board}/${thread.id}`}>
                  <strong>{thread.title}</strong>
                </Link>
                <small className="muted">{boardLabel(thread.board, customBoards, catalogEdits)} · {timeAgo(thread.createdAt)}</small>
              </span>
              <span className="row">
                <button type="button" className="btn btn-primary btn-small" onClick={() => act("approveThread", { id: thread.id })}>
                  Approve
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-small"
                  onClick={() => {
                    if (!window.confirm(`Remove “${thread.title}”?`)) return;
                    void act("deleteThread", { id: thread.id });
                  }}
                >
                  Remove
                </button>
              </span>
            </div>
          ))}
        </section>
      ) : null}
      <section className="panel">
        <div className="panel-pad">
          <h2>Recent threads</h2>
        </div>
        {recent.map((thread) => (
          <div key={thread.id} className="board-row staff-row">
            <span>
              {thread.approved === false ? <span className="pin-mark">Pending</span> : null}
              {thread.pinned ? <span className="pin-mark">Pinned</span> : null}
              <Link href={`/boards/${thread.board}/${thread.id}`}>
                <strong>{thread.title}</strong>
              </Link>
              <small className="muted">{boardLabel(thread.board, customBoards, catalogEdits)} · {timeAgo(lastActive(thread))}</small>
            </span>
            <span className="row">
              {hasFullAccess(user.role) ? (
                <button type="button" className="btn btn-ghost btn-small" onClick={() => act("pinThread", { id: thread.id })}>
                  {thread.pinned ? "Unpin" : "Pin"}
                </button>
              ) : null}
              {canModerate(user.role) ? (
                <button
                  type="button"
                  className="btn btn-danger btn-small"
                  onClick={() => {
                    if (window.confirm("Remove this thread?")) void act("deleteThread", { id: thread.id });
                  }}
                >
                  Remove
                </button>
              ) : null}
            </span>
          </div>
        ))}
      </section>
      {hasFullAccess(user.role) && memberRequests.length > 0 ? (
        <section className="panel panel-pad stack">
          <h2>Waiting on you</h2>
          {memberRequests.map((request) => {
            const target = members.find((member) => member.id === request.targetId);
            const from = members.find((member) => member.id === request.fromId);
            return (
              <div key={request.id} className="spread">
                <span>
                  <strong>{from?.username ?? "Admin"}</strong> wants to {request.kind} <strong>{target?.username ?? "a member"}</strong>
                  <small className="snippet">{request.reason}</small>
                </span>
                <span className="row">
                  <button type="button" className="btn btn-primary btn-small" onClick={() => act("resolveMemberRequest", { id: request.id, allow: true })}>
                    Allow
                  </button>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => act("resolveMemberRequest", { id: request.id, allow: false })}>
                    Deny
                  </button>
                </span>
              </div>
            );
          })}
        </section>
      ) : null}
      <section className="panel panel-pad">
        <h2>Roster</h2>
        <div className="roster">
          {roster.map((member) => (
            <div key={member.id}>
              <span className="who">
                <span>
                  <span {...nameColorAttrs(member.nameColor, "", member.nameColor2, member.nameAnimate)}>{member.username}</span> <RankTags person={member} />
                  {member.banned ? <em className="pill pill-staff">Banned</em> : null}
                </span>
                <small className="muted">
                  {[
                    member.channels?.twitch && `Twitch ${member.channels.twitch}`,
                    member.channels?.kick && `Kick ${member.channels.kick}`,
                    member.channels?.youtube && `YouTube ${member.channels.youtube}`,
                    member.channels?.tiktok && `TikTok ${member.channels.tiktok}`,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "No channels yet"}
                </small>
              </span>
              <span className="row">
                <span className="muted">{member.points} pts</span>
                {user.role === "owner" || user.role === "co-owner" || user.role === "creator" ? (
                  <PointAdjust memberId={member.id} username={member.username} act={act} />
                ) : null}
                {(user.role === "creator" || user.role === "owner") && member.role !== "creator" && member.id !== user.id ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      const next = window.prompt(`New password for ${member.username}. At least 8 characters.`);
                      if (!next) return;
                      void act("setMemberPassword", { id: member.id, password: next }).catch((err: unknown) => {
                        window.alert(err instanceof Error ? err.message : "Could not set that password");
                      });
                    }}
                  >
                    Set password
                  </button>
                ) : null}
                {hasFullAccess(user.role) && member.role !== "creator" && member.id !== user.id ? (
                  <>
                    <select
                      className="select"
                      aria-label={`Rank for ${member.username}`}
                      value={member.role}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (value === "streamer" || value === "vip" || value === "recruiter" || value === "headAdmin" || value === "eventOrganiser") {
                          const on =
                            value === "streamer"
                              ? !member.streamer
                              : value === "vip"
                                ? !hasGoldVip(member.badges)
                                : value === "recruiter"
                                  ? !member.recruiter
                                  : value === "headAdmin"
                                    ? !member.headAdmin
                                    : !member.eventOrganiser;
                          void act("setTag", { id: member.id, tag: value, on });
                          return;
                        }
                        void act("setRole", { id: member.id, role: value });
                      }}
                    >
                      <option value="member">Member</option>
                      <option value="moderator">Moderator</option>
                      <option value="admin">Admin</option>
                      <option value="co-owner">Co-owner</option>
                      {user.role === "creator" || user.role === "owner" || member.role === "owner" ? <option value="owner">Owner</option> : null}
                      <option value="streamer">{member.streamer ? "Remove streamer tag" : "Streamer"}</option>
                      <option value="vip">{hasGoldVip(member.badges) ? "Remove VIP tag" : "VIP"}</option>
                      <option value="recruiter">{member.recruiter ? "Remove recruiter tag" : "Recruiter"}</option>
                      <option value="headAdmin">{member.headAdmin ? "Remove head admin tag" : "Head admin"}</option>
                      <option value="eventOrganiser">{member.eventOrganiser ? "Remove event organiser tag" : "Event organiser"}</option>
                    </select>
                    {member.role === "owner" || member.role === "co-owner" ? null : (
                      <>
                        <select
                          className="select"
                          aria-label={`Warning reason for ${member.username}`}
                          value={warningReason[member.id] ?? ""}
                          onChange={(event) => setWarningReason((current) => ({ ...current, [member.id]: event.target.value }))}
                        >
                          <option value="">Reason</option>
                          {WARNING_REASONS.map((reason) => (
                            <option key={reason.id} value={reason.id}>
                              {reason.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-ghost btn-small"
                          disabled={!warningReason[member.id]}
                          onClick={() => {
                            const reason = warningReason[member.id];
                            if (!reason) return;
                            void act("warnMember", { id: member.id, reason }).then(() => {
                              setWarningReason((current) => ({ ...current, [member.id]: "" }));
                            });
                          }}
                        >
                          Give warning (−20)
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-small"
                          onClick={() => {
                            const kind = member.banned ? "unban" : "ban";
                            if (!window.confirm(member.banned ? `Unban ${member.username}?` : `Ban ${member.username}?`)) return;
                            void act("ownerMemberAction", { id: member.id, kind });
                          }}
                        >
                          {member.banned ? "Unban" : "Ban"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-small"
                          onClick={() => {
                            if (!window.confirm(`Remove ${member.username} from the forum?`)) return;
                            void act("ownerMemberAction", { id: member.id, kind: "remove" });
                          }}
                        >
                          Remove member
                        </button>
                      </>
                    )}
                  </>
                ) : null}
                {hasFullAccess(user.role) && (member.role === "creator" || member.id === user.id) ? (
                  <select
                    className="select"
                    aria-label={`Tags for ${member.username}`}
                    value=""
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value !== "streamer" && value !== "vip" && value !== "recruiter" && value !== "headAdmin" && value !== "eventOrganiser") return;
                      const on =
                        value === "streamer"
                          ? !member.streamer
                          : value === "vip"
                            ? !hasGoldVip(member.badges)
                            : value === "recruiter"
                              ? !member.recruiter
                              : value === "headAdmin"
                                ? !member.headAdmin
                                : !member.eventOrganiser;
                      void act("setTag", { id: member.id, tag: value, on });
                    }}
                  >
                    <option value="">Tags</option>
                    <option value="streamer">{member.streamer ? "Remove streamer tag" : "Streamer"}</option>
                    <option value="vip">{hasGoldVip(member.badges) ? "Remove VIP tag" : "VIP"}</option>
                    <option value="recruiter">{member.recruiter ? "Remove recruiter tag" : "Recruiter"}</option>
                    <option value="headAdmin">{member.headAdmin ? "Remove head admin tag" : "Head admin"}</option>
                    <option value="eventOrganiser">{member.eventOrganiser ? "Remove event organiser tag" : "Event organiser"}</option>
                  </select>
                ) : null}
                {user.role === "admin" && !hasFullAccess(member.role) && member.id !== user.id ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => {
                        const reason = window.prompt(`Why should the owner ban ${member.username}?`);
                        if (!reason) return;
                        void act("requestMemberAction", { id: member.id, kind: "ban", reason });
                      }}
                    >
                      Ask to ban
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => {
                        const reason = window.prompt(`Why should the owner remove ${member.username}?`);
                        if (!reason) return;
                        void act("requestMemberAction", { id: member.id, kind: "remove", reason });
                      }}
                    >
                      Ask to remove
                    </button>
                  </>
                ) : null}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

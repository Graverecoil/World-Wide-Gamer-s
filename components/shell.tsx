"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { displayName, FLOOR_ITEMS, isHidden } from "@/lib/catalog";
import { BOARDS, POINTS } from "@/lib/constants";
import { useForum } from "@/components/forum-provider";
import { RankTags, nameColorAttrs } from "@/components/ui";
import { isStaff } from "@/lib/types";

function pingHref(href: string) {
  return href.startsWith("/chat/") || href.startsWith("/boards/") ? href : "/lounge";
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, flash, warnings, pings, act, logout, customBoards, catalogEdits } = useForum();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [codOpen, setCodOpen] = useState<boolean | null>(null);
  const [techOpen, setTechOpen] = useState<boolean | null>(null);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    const titles: [string, string][] = [
      ["/lounge", "Lounge"],
      ["/chat", "Chat rooms"],
      ["/voice", "Voice chat"],
      ["/streamers", "Streamers"],
      ["/creators", "Supported stream"],
      ["/appreciation", "Appreciation"],
      ["/artwork", "Artwork"],
      ["/clips", "Video clips"],
      ["/rewards", "Member rewards"],
      ["/tickets", "Tickets"],
      ["/staff", "Staff ops"],
      ["/profile", "Profile"],
      ["/boards/events", "Events"],
      ["/boards", "Boards"],
      ["/rules", "Rules"],
    ];
    const added = customBoards.find((board) => path === `/boards/${board.slug}` || path.startsWith(`/boards/${board.slug}/`));
    const match = titles.find(([href]) => path === href || path.startsWith(`${href}/`));
    document.title = added ? `${added.name} · World Wide Gamers` : match ? `${match[1]} · World Wide Gamers` : "World Wide Gamers Community";
  }, [path, customBoards]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!user) return null;

  const active = (href: string) => path === href || path.startsWith(`${href}/`);
  const shown = (slug: string) => !isHidden(catalogEdits, `board:${slug}`);
  const codBoards = BOARDS.filter((board) => board.group === "cod" && shown(board.slug) && !isHidden(catalogEdits, "group:cod"));
  const techBoards = BOARDS.filter((board) => board.group === "tech" && shown(board.slug) && !isHidden(catalogEdits, "group:tech"));
  const boardName = (slug: string, fallback: string) => displayName(catalogEdits, `board:${slug}`, fallback);
  const floorItems = FLOOR_ITEMS.filter((item) => !isHidden(catalogEdits, item.key)).map((item) => ({
    href: item.href,
    label: displayName(catalogEdits, item.key, item.name),
  }));
  const eventsHidden = isHidden(catalogEdits, "board:events");
  const floorsBeforeTech = [
    ...floorItems.filter((item) => item.href === "/chat" || item.href === "/voice"),
    ...(eventsHidden ? [] : [{ href: "/boards/events", label: boardName("events", "Events") }]),
  ];
  const floorsAfterTech = floorItems.filter((item) => item.href !== "/chat" && item.href !== "/voice");
  const codHere = codBoards.some((board) => active(`/boards/${board.slug}`));
  const techHere = techBoards.some((board) => active(`/boards/${board.slug}`));
  const showCod = codOpen === null ? codHere : codOpen;
  const showTech = techOpen === null ? techHere : techOpen;
  const addedBoards = customBoards.filter((board) => board.place === "board");
  const addedFloors = customBoards.filter((board) => board.place === "floor");

  return (
    <div className="shell">
      <div className={open ? "scrim show" : "scrim"} onClick={() => setOpen(false)} />
      <aside className={open ? "side open" : "side"}>
        <Link href="/lounge" className="side-brand">
          <img src="/brand/emblem.png" alt="" />
          <span>
            <strong>World Wide Gamers</strong>
            <small>Global gaming family</small>
          </span>
        </Link>
        <Link href="/profile" className="side-user">
          <span className="avatar" aria-hidden="true">
            <span>{user.username.slice(0, 1).toUpperCase()}</span>
          </span>
          <span className="who">
            <strong {...nameColorAttrs(user.nameColor, "", user.nameColor2, user.nameAnimate)}>{user.username}</strong>
            <RankTags person={user} />
            <small>
              {user.title ? `${user.title} · ` : ""}
              {user.points} pts
            </small>
          </span>
        </Link>
        <nav className="side-scroll">
          <Link href="/lounge" className={active("/lounge") ? "nav-link active" : "nav-link"} aria-current={active("/lounge") ? "page" : undefined}>
            Lounge
          </Link>
          <p className="nav-label">Boards</p>
          {BOARDS.filter((board) => board.slug === "bulletin" && shown(board.slug)).map((board) => (
            <Link
              key={board.slug}
              href={`/boards/${board.slug}`}
              className={active(`/boards/${board.slug}`) ? "nav-link active" : "nav-link"}
              aria-current={active(`/boards/${board.slug}`) ? "page" : undefined}
            >
              {boardName(board.slug, board.name)}
            </Link>
          ))}
          {codBoards.length > 0 ? (
          <button
            type="button"
            className={codHere ? "nav-link nav-parent active" : "nav-link nav-parent"}
            aria-expanded={showCod}
            onClick={() => setCodOpen((value) => (value === null ? !codHere : !value))}
          >
            {displayName(catalogEdits, "group:cod", "Call of Duty")}
            <span aria-hidden="true">{showCod ? "▾" : "▸"}</span>
          </button>
          ) : null}
          {showCod && codBoards.length > 0 ? (
            <div className="nav-drop">
              {codBoards.map((board) => (
                <Link
                  key={board.slug}
                  href={`/boards/${board.slug}`}
                  className={active(`/boards/${board.slug}`) ? "nav-link active" : "nav-link"}
                  aria-current={active(`/boards/${board.slug}`) ? "page" : undefined}
                >
                  {boardName(board.slug, board.name)}
                </Link>
              ))}
            </div>
          ) : null}
          {BOARDS.filter((board) => board.group !== "cod" && board.group !== "tech" && board.slug !== "bulletin" && board.slug !== "events" && shown(board.slug)).map((board) => (
            <Link
              key={board.slug}
              href={`/boards/${board.slug}`}
              className={active(`/boards/${board.slug}`) ? "nav-link active" : "nav-link"}
              aria-current={active(`/boards/${board.slug}`) ? "page" : undefined}
            >
              {boardName(board.slug, board.name)}
            </Link>
          ))}
          {addedBoards.map((board) => (
            <Link
              key={board.slug}
              href={`/boards/${board.slug}`}
              className={active(`/boards/${board.slug}`) ? "nav-link active" : "nav-link"}
              aria-current={active(`/boards/${board.slug}`) ? "page" : undefined}
            >
              {board.name}
            </Link>
          ))}
          <p className="nav-label">Floors</p>
          {floorsBeforeTech.map((item) => (
            <Link key={item.href} href={item.href} className={active(item.href) ? "nav-link active" : "nav-link"} aria-current={active(item.href) ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
          {techBoards.length > 0 ? (
          <button
            type="button"
            className={techHere ? "nav-link nav-parent active" : "nav-link nav-parent"}
            aria-expanded={showTech}
            onClick={() => setTechOpen((value) => (value === null ? !techHere : !value))}
          >
            {displayName(catalogEdits, "group:tech", "Tech help")}
            <span aria-hidden="true">{showTech ? "▾" : "▸"}</span>
          </button>
          ) : null}
          {showTech && techBoards.length > 0 ? (
            <div className="nav-drop">
              {techBoards.map((board) => (
                <Link
                  key={board.slug}
                  href={`/boards/${board.slug}`}
                  className={active(`/boards/${board.slug}`) ? "nav-link active" : "nav-link"}
                  aria-current={active(`/boards/${board.slug}`) ? "page" : undefined}
                >
                  {boardName(board.slug, board.name)}
                </Link>
              ))}
            </div>
          ) : null}
          {floorsAfterTech.map((item) => (
            <Link key={item.href} href={item.href} className={active(item.href) ? "nav-link active" : "nav-link"} aria-current={active(item.href) ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
          {addedFloors.map((board) => (
            <Link
              key={board.slug}
              href={`/boards/${board.slug}`}
              className={active(`/boards/${board.slug}`) ? "nav-link active" : "nav-link"}
              aria-current={active(`/boards/${board.slug}`) ? "page" : undefined}
            >
              {board.name}
            </Link>
          ))}
          <Link href="/tickets" className={active("/tickets") ? "nav-link active" : "nav-link"} aria-current={active("/tickets") ? "page" : undefined}>
            Tickets
          </Link>
          <Link href="/staff" className={active("/staff") ? "nav-link active" : "nav-link"} aria-current={active("/staff") ? "page" : undefined}>
            Staff ops {isStaff(user.role) ? "" : "· locked"}
          </Link>
        </nav>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={async () => {
            await logout();
            router.push("/");
          }}
        >
          Log out
        </button>
      </aside>
      <div className="main">
        <button type="button" className="menu-btn" onClick={() => setOpen(true)}>
          Menu
        </button>
        {flash ? (
          <p className="flash" role="status">
            {flash}
          </p>
        ) : null}
        {warnings.map((warning) => (
          <section key={warning.id} className="panel panel-pad stack warning-note" role="status">
            <p className="kicker">Rules warning</p>
            <p>Staff warned you for breaking a rule: {warning.reason}. You lost {POINTS.warning} points.</p>
            <p className="muted">
              Read the <Link href="/rules">rules</Link> before you post again.
            </p>
            <button type="button" className="btn btn-primary btn-small" onClick={() => void act("dismissWarning", { id: warning.id })}>
              I understand
            </button>
          </section>
        ))}
        {pings.map((ping) => (
          <section key={ping.id} className="panel panel-pad stack ping-note" role="status">
            <p className="kicker">You were tagged</p>
            <p>{ping.text}</p>
            <div className="row">
              <Link href={pingHref(ping.href)} className="btn btn-primary btn-small">
                Open
              </Link>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => void act("dismissPing", { id: ping.id })}>
                Dismiss
              </button>
            </div>
          </section>
        ))}
        {children}
      </div>
    </div>
  );
}

import Link from "next/link";
import { displayName, FLOOR_ITEMS, isHidden } from "@/lib/catalog";
import { BOARDS } from "@/lib/constants";
import { readDb } from "@/lib/db";
import { HeroActions, PublicBar } from "@/components/public-bar";
import { BoardCard } from "@/components/ui";

export const dynamic = "force-dynamic";

const floors = [
  { href: "/chat", name: "Chat rooms", blurb: "Text only. A lobby, looking-for-group, and a typed room for each game." },
  { href: "/voice", name: "Voice chat", blurb: "Three channels each for BO7, Rebirth, Warzone, GTA VI, and Fortnite, plus members chitchat and staff voice." },
  { href: "/streamers", name: "Streamers", blurb: "Schedules, raid plans, and a board for who is live right now." },
  { href: "/signup", name: "Tech help", blurb: "A board each for OBS, Twitch, Kick, TikTok, YouTube, StreamElements, Streamlabs, Aitum, and TikFinity." },
  { href: "/creators", name: "Supported creators", blurb: "Members tag a creator to say they supported the stream." },
  { href: "/appreciation", name: "Appreciation", blurb: "Streamers tag a member and say thank you for the support." },
  { href: "/artwork", name: "Artwork", blurb: "Member pieces, thumbnails, and studies in the community colors." },
  { href: "/clips", name: "Video clips", blurb: "Moments worth keeping, with a link when you have the replay." },
  { href: "/rewards", name: "Member rewards", blurb: "Points from taking part. Badges and titles that stay in the forum." },
];

export default async function HomePage() {
  const edits = await readDb()
    .then((db) => db.catalogEdits)
    .catch(() => []);
  const publicFloors = floors
    .map((floor) => {
      const match = FLOOR_ITEMS.find((item) => item.href === floor.href);
      const key = floor.href === "/signup" ? "group:tech" : match?.key ?? "";
      return { ...floor, name: key ? displayName(edits, key, floor.name) : floor.name, hidden: key ? isHidden(edits, key) : false };
    })
    .filter((floor) => !floor.hidden);
  return (
    <>
      <PublicBar />
      <main className="public-main">
        <section className="hero">
          <img
            className="hero-banner"
            src="/brand/banner.png"
            alt="Welcome to World Wide Gamers Community. Game, Stream, Connect, Grow Together."
          />
          <div className="hero-panel panel">
            <img className="emblem-xl" src="/brand/emblem.png" alt="World Wide Gamers Community emblem" />
            <div>
              <p className="kicker">Members forum</p>
              <h1>Be part of our global gaming family</h1>
              <p className="lede">
                Boards for Call of Duty (Warzone, Rebirth, Multiplayer, and BO7), Fortnite, and GTA VI. Chat rooms, voice channels, streamers, supported creators, appreciation, artwork, clips, and member rewards. Sign up and log in to come inside.
              </p>
              <HeroActions />
            </div>
          </div>
          <figure className="gif-frame">
            <img src="/brand/welcome.gif" alt="Welcome to World Wide Gamers. Belong, connect, game together." />
            <figcaption>Belong · Connect · Game Together</figcaption>
          </figure>
        </section>

        <section className="pillars" aria-label="What we do">
          {[
            ["Game", "Boards that are still here tomorrow."],
            ["Stream", "Schedules, raids, and live pings."],
            ["Connect", "Chat rooms and a thank-you wall."],
            ["Grow Together", "Points, badges, and creators we back."],
          ].map(([title, copy]) => (
            <article key={title} className="pillar panel">
              <h2>{title}</h2>
              <p>{copy}</p>
            </article>
          ))}
        </section>

        <section className="wrap stack">
          <header className="page-head">
            <p className="kicker">The floors</p>
            <h2>Pick a board when you are in</h2>
            <p className="lede">Posts stay behind the door. The map is public so you know what you are joining.</p>
          </header>
          <div className="board-grid">
            {BOARDS.filter((board) => board.group !== "tech" && !isHidden(edits, `board:${board.slug}`)).map((board) => (
              <BoardCard key={board.slug} board={{ ...board, name: displayName(edits, `board:${board.slug}`, board.name) }} href="/signup" meta="Members only" />
            ))}
          </div>
        </section>

        <section className="wrap stack">
          <header className="page-head">
            <p className="kicker">Also inside</p>
            <h2>More than a matchmaking board</h2>
          </header>
          <div className="board-grid">
            {publicFloors.map((floor) => (
              <Link key={floor.href} href="/signup" className="floor-card panel">
                <strong>{floor.name}</strong>
                <p>{floor.blurb}</p>
                <em>Members only</em>
              </Link>
            ))}
            <Link href="/rules" className="floor-card panel">
              <strong>Rules</strong>
              <p>Read them before you create an account. The door opens after you agree.</p>
              <em>Open to everyone</em>
            </Link>
          </div>
        </section>
        <footer className="site-foot">
          World Wide Gamers Community · <Link href="/rules">Rules</Link>
        </footer>
      </main>
    </>
  );
}

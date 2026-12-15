import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import fs from "fs";
import path from "path";
import { EMPTY_CHANNELS } from "@/lib/channels";
import { usesPostgres, withForumLock } from "@/lib/sql-store";
import { nameColorValue, VOICE_ROOMS } from "@/lib/constants";
import { canModerate, canStaffChat, hasFullAccess, type ChatMessage, type ClientState, type CustomBoard, type DB, type Role, type StreamChannels, type Thread, type Ticket, type User, type Warning } from "@/lib/types";

const SCRYPT = { N: 16384, r: 8, p: 1 } as const;
const file = path.join(process.cwd(), "data", "forum.json");

export function nid(prefix: string) {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32, SCRYPT).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 32, SCRYPT);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export const DUMMY_HASH = hashPassword("wwg-dummy-password");

function demoPassword() {
  return randomBytes(18).toString("base64url");
}

function rememberDemoPasswords(lines: string[]) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "seed-accounts.txt"), `${lines.join("\n")}\n`, "utf8");
}

function createUser(input: {
  id: string;
  username: string;
  email: string;
  password: string;
  role: User["role"];
  streamer?: boolean;
  points: number;
  badges: string[];
  title?: string;
  bio: string;
  joinedAt: number;
}): User {
  return {
    id: input.id,
    username: input.username,
    email: input.email,
    passwordHash: hashPassword(input.password),
    role: input.role,
    streamer: input.streamer === true,
    recruiter: false,
    headAdmin: false,
    eventOrganiser: false,
    vip: false,
    points: input.points,
    badges: input.badges,
    nameColor: "",
    nameColor2: "",
    nameAnimate: false,
    title: input.title ?? "",
    bio: input.bio,
    joinedAt: input.joinedAt,
    chatDay: "",
    chatEarned: 0,
    liveDay: "",
    channels: { ...EMPTY_CHANNELS },
  };
}

function makeThread(
  board: string,
  title: string,
  body: string,
  authorId: string,
  hoursAgo: number,
  replies: { authorId: string; body: string; hoursAgo: number }[],
  pinned = false,
): Thread {
  return {
    id: nid("t"),
    board,
    title,
    body,
    authorId,
    createdAt: Date.now() - hoursAgo * 3600_000,
    pinned,
    approved: true,
    replies: replies.map((reply) => ({
      id: nid("r"),
      authorId: reply.authorId,
      body: reply.body,
      createdAt: Date.now() - reply.hoursAgo * 3600_000,
    })),
  };
}

function msg(room: string, authorId: string, body: string, minsAgo: number): ChatMessage {
  return {
    id: nid("m"),
    room,
    authorId,
    body,
    createdAt: Date.now() - minsAgo * 60_000,
  };
}

function seed(): DB {
  const day = 86400_000;
  const now = Date.now();
  const passwords = {
    NightWatch: demoPassword(),
    NorthDesk: demoPassword(),
    NovaStrike: demoPassword(),
    HarborKid: demoPassword(),
    LinaDrops: demoPassword(),
    ViceCounty: demoPassword(),
    KiteWire: demoPassword(),
    Rookie: demoPassword(),
  };
  rememberDemoPasswords([
    "Local demo passwords for a freshly created database. They are not stored in git.",
    "Change them from Profile after you sign in.",
    "",
    ...Object.entries(passwords).map(([username, password]) => `${username} ${password}`),
  ]);
  const users = [
    createUser({
      id: "night",
      username: "NightWatch",
      email: "nightwatch@wwg.community",
      password: passwords.NightWatch,
      role: "owner",
      points: 860,
      badges: ["name-colour", "founders", "vanguard"],
      title: "Vanguard",
      bio: "I keep the lights on and the boards readable.",
      joinedAt: now - 140 * day,
    }),
    createUser({
      id: "north",
      username: "NorthDesk",
      email: "northdesk@wwg.community",
      password: passwords.NorthDesk,
      role: "admin",
      points: 240,
      badges: ["name-colour"],
      bio: "Ops. I read the reports before I touch a thread.",
      joinedAt: now - 110 * day,
    }),
    createUser({
      id: "nova",
      username: "NovaStrike",
      email: "nova@wwg.community",
      password: passwords.NovaStrike,
      role: "member",
      streamer: true,
      points: 210,
      badges: ["name-colour", "name-animate", "patron"],
      bio: "Warzone most nights. Chat picks the drop when I am live.",
      joinedAt: now - 80 * day,
    }),
    createUser({
      id: "harbor",
      username: "HarborKid",
      email: "harbor@wwg.community",
      password: passwords.HarborKid,
      role: "member",
      points: 160,
      badges: ["name-animate"],
      bio: "Rebirth landings, explained slowly.",
      joinedAt: now - 60 * day,
    }),
    createUser({
      id: "lina",
      username: "LinaDrops",
      email: "lina@wwg.community",
      password: passwords.LinaDrops,
      role: "member",
      streamer: true,
      points: 175,
      badges: ["name-animate", "patron"],
      bio: "Fortnite blocks, then whatever chat votes for.",
      joinedAt: now - 40 * day,
    }),
    createUser({
      id: "vice",
      username: "ViceCounty",
      email: "vice@wwg.community",
      password: passwords.ViceCounty,
      role: "member",
      points: 130,
      badges: ["name-colour"],
      bio: "Crew nights and the photo spots I keep going back to.",
      joinedAt: now - 30 * day,
    }),
    createUser({
      id: "kite",
      username: "KiteWire",
      email: "kite@wwg.community",
      password: passwords.KiteWire,
      role: "member",
      points: 150,
      badges: [],
      bio: "Call of Duty 7, usually the objective modes.",
      joinedAt: now - 20 * day,
    }),
    createUser({
      id: "rookie",
      username: "Rookie",
      email: "rookie@wwg.community",
      password: passwords.Rookie,
      role: "member",
      points: 36,
      badges: [],
      bio: "New around here. Mostly Rebirth and Warzone.",
      joinedAt: now - 2 * day,
    }),
  ];

  const threads = [
    makeThread(
      "bulletin",
      "Start here",
      "Welcome in. Read the rules, then pick a board and say what you play.\n\nChat rooms are for live talk. Boards are for anything that should still be here tomorrow. Points and badges live under Member Rewards. If you stream, drop a live ping on the Streamers floor.\n\nBe decent and you will rarely need staff.",
      "night",
      48,
      [{ authorId: "rookie", body: "Signed up last night and the rules page actually answered my questions. Heading to the Rebirth board next.", hoursAgo: 20 }],
      true,
    ),
    makeThread(
      "bulletin",
      "Member rewards are open",
      "Points are for taking part, not for farming chat with one-word messages. Threads, art, clips, and real shoutouts pay more. The shop is cosmetic: titles and badges inside World Wide Gamers only.",
      "night",
      12,
      [{ authorId: "lina", body: "Saving for the Highlight Reel badge. The clip board is about to get noisy.", hoursAgo: 6 }],
    ),
    makeThread(
      "cod7",
      "Ranked climb without tilting the squad",
      "I stopped swapping loadouts every death and my Call of Duty 7 nights got calmer. One AR, one SMG, and a class for the map I hate. What are you refusing to take off this week?",
      "kite",
      26,
      [{ authorId: "nova", body: "The quiet footsteps setup. I will take a worse gun if I can hear the stairwell.", hoursAgo: 8 }],
    ),
    makeThread(
      "cod7",
      "New to this board. What should I learn first?",
      "I know Warzone better than the multiplayer side. If you had one mode and one setting to fix before I jump into Call of Duty 7 ranked, what is it?",
      "rookie",
      5,
      [{ authorId: "kite", body: "Play one objective mode until the spawns feel boring. Then take that into ranked.", hoursAgo: 3 }],
    ),
    makeThread(
      "warzone",
      "First circle rotations we are actually using",
      "Hot drop is fun until it is the third game in a row and nobody has plates. We have been taking a wide edge and only fighting teams that are already hurt. Less cinematic. We are alive for the endgame.",
      "harbor",
      18,
      [{ authorId: "nova", body: "I will still hot drop if the squad votes, but somebody has to say the boring plan out loud.", hoursAgo: 4 }],
    ),
    makeThread(
      "warzone",
      "Who is on the UAV?",
      "If nobody calls it, I will. Post your squad roles for the night: entry, support, cash, and the person who is allowed to say we leave.",
      "vice",
      9,
      [],
    ),
    makeThread(
      "rebirth",
      "Prison roof is a trap and I keep taking it",
      "I know the sightlines. I go up there anyway. Tell me the Rebirth landing you trust when the squad wants a fight but also wants a second chance that is not instant.",
      "harbor",
      7,
      [{ authorId: "rookie", body: "We land low, take one fight, and reset if it gets loud. Roof is for when we are already kitted.", hoursAgo: 2 }],
    ),
    makeThread(
      "rebirth",
      "Evening Rebirth trio",
      "GMT evenings, mic on, no rage if the queue sends us back tired. Say your platform if you want in and I will watch this thread.",
      "lina",
      15,
      [{ authorId: "harbor", body: "PC, evenings. I can do two hours after 8.", hoursAgo: 11 }],
    ),
    makeThread(
      "fortnite",
      "Creative maps worth a whole night",
      "Not the one everybody already knows. I want a map you would still load with a four-stack on a Friday. Drop the code and one sentence on why it works for a squad.",
      "lina",
      22,
      [{ authorId: "rookie", body: "Anything with a short round and a rematch. Our group falls apart if the walk back to the lobby takes too long.", hoursAgo: 10 }],
    ),
    makeThread(
      "fortnite",
      "Ranked without burning the friendship",
      "One more game is how we ruin a good night. We are trying a two-win stop or a ninety minute stop, whichever comes first. How do you end a Fortnite session while everyone still likes each other?",
      "nova",
      6,
      [],
    ),
    makeThread(
      "gta6",
      "Crew colors and the car meet",
      "When the session is on, I want one crew color and a meeting spot we reuse so new people can find us without a ten message argument. Drop your color and a landmark you will actually wait at.",
      "vice",
      28,
      [{ authorId: "kite", body: "Black and electric blue. I will wait where the lights are, not in an alley I cannot describe on voice.", hoursAgo: 9 }],
    ),
    makeThread(
      "gta6",
      "Photo spots you go back to",
      "Night, near the water, is where GTA VI looks ridiculous in a good way. Post the spot you keep returning to. The art board is there if you want to drop the picture after.",
      "harbor",
      8,
      [],
    ),
    makeThread(
      "streamers",
      "Post your weekly window, not your whole life",
      "One or two sentences. Platform, days, and the game you are actually playing. People cannot raid a schedule that changes every hour.",
      "nova",
      16,
      [{ authorId: "lina", body: "TikTok and Twitch, Tuesday and Thursday. Fortnite, then a Rebirth block if chat asks. Same hours are on the creators list.", hoursAgo: 7 }],
    ),
    makeThread(
      "streamers",
      "Asking for a raid without making it weird",
      "Show up in their chat first. Know the game they are in. One line is enough: I have a small lobby in the same title if you want a raid later. The streamer lounge is the right room, not every board.",
      "kite",
      4,
      [],
    ),
  ];

  return {
    version: 1,
    users,
    sessions: [],
    threads,
    messages: [
      msg("general", "nova", "Lobby is open. Warzone, then a Rebirth block if people want it.", 40),
      msg("general", "rookie", "I can do Rebirth. Mic is on.", 28),
      msg("general", "night", "Keep the squad-up posts in LFG so this room stays readable.", 12),
      msg("lfg", "harbor", "PC, EU, Rebirth trios. One more.", 50),
      msg("lfg", "vice", "PS5, GTA crew later tonight. Mic preferred.", 18),
      msg("cod7", "kite", "Search is sweaty. Objective if anyone wants a calmer game.", 35),
      msg("cod7", "nova", "I am in for objective. No ranked for me tonight.", 15),
      msg("warzone", "nova", "Dropping the edge of the first circle. Say if you want in before I ready up.", 22),
      msg("warzone", "harbor", "In. I have cash for the UAV.", 8),
      msg("rebirth", "rookie", "Died to the roof again. I am not learning.", 16),
      msg("rebirth", "lina", "Land low with us then. We are queuing now.", 6),
      msg("fortnite", "lina", "Creative for twenty minutes, then ranked. Who has a map worth it?", 30),
      msg("fortnite", "rookie", "I can do ranked after. No fill.", 11),
      msg("gta6", "vice", "Meet at the water lights. Black and blue.", 25),
      msg("gta6", "kite", "On the way. Do not start the chase without me.", 9),
      msg("streamers", "nova", "Going live in ten on Twitch. Warzone, chat chooses the drop.", 19),
      msg("streamers", "lina", "I can raid you after my Fortnite block if you are still up.", 5),
      msg("staff", "north", "The bulletin threads are doing the job. I do not think we need another announcement today.", 80),
      msg("staff", "night", "Agreed. I will pin the rewards post if it slips. Live pings look fine.", 30),
    ],
    artworks: [
      {
        id: nid("art"),
        authorId: "nova",
        title: "Raid night",
        caption: "Thumbnail study in the community colors. Twitch on one side, the other side running hot.",
        image: "preset:signal",
        createdAt: now - 3 * day,
        likes: ["lina", "kite"],
      },
      {
        id: nid("art"),
        authorId: "vice",
        title: "Water lights",
        caption: "The meet-up spot, if the session ever lets me stand still.",
        image: "preset:vice",
        createdAt: now - 2 * day,
        likes: ["kite", "harbor"],
      },
      {
        id: nid("art"),
        authorId: "kite",
        title: "Blue side, red side",
        caption: "How every close game feels from the scoreboard.",
        image: "preset:split",
        createdAt: now - 36 * 3600_000,
        likes: ["nova"],
      },
      {
        id: nid("art"),
        authorId: "lina",
        title: "Queue ring",
        caption: "Fortnite nights, drawn like a loading halo.",
        image: "preset:orbit",
        createdAt: now - 20 * 3600_000,
        likes: ["rookie", "nova"],
      },
      {
        id: nid("art"),
        authorId: "harbor",
        title: "Global lobby",
        caption: "A little emblem study. The planet stays in the middle.",
        image: "preset:earth",
        createdAt: now - 8 * 3600_000,
        likes: ["night", "rookie"],
      },
    ],
    clips: [
      {
        id: nid("clip"),
        authorId: "harbor",
        title: "No plates, still said I had it",
        game: "rebirth",
        url: "",
        caption: "Last circle, one mag, and a bad idea that worked. Written down because the replay ate itself.",
        createdAt: now - 26 * 3600_000,
        likes: ["rookie", "lina"],
      },
      {
        id: nid("clip"),
        authorId: "lina",
        title: "The fourth game was the one",
        game: "fortnite",
        url: "",
        caption: "We stopped after this win, which is the whole point of the thread on the Fortnite board.",
        createdAt: now - 14 * 3600_000,
        likes: ["nova"],
      },
      {
        id: nid("clip"),
        authorId: "vice",
        title: "Crew photo by the water",
        game: "gta6",
        url: "",
        caption: "Black and blue, lights behind us, nobody in a chase yet. The still is going on the art board next.",
        createdAt: now - 5 * 3600_000,
        likes: ["kite"],
      },
    ],
    appreciations: [
      {
        id: nid("a"),
        fromId: "lina",
        toId: "rookie",
        toName: "Rookie",
        message: "Thank you for supporting the Fortnite stream. You stayed through the ranked block.",
        createdAt: now - 18 * 3600_000,
      },
      {
        id: nid("a"),
        fromId: "harbor",
        toId: "lina",
        toName: "LinaDrops",
        message: "Thanks for the support on the Rebirth stream. The landing call was the good kind.",
        createdAt: now - 9 * 3600_000,
      },
      {
        id: nid("a"),
        fromId: "vice",
        toId: "kite",
        toName: "KiteWire",
        message: "Thank you for supporting the crew night. You waited at the lights.",
        createdAt: now - 4 * 3600_000,
      },
      {
        id: nid("a"),
        fromId: "nova",
        toId: "harbor",
        toName: "HarborKid",
        message: "Thanks for supporting the Warzone stream. You stayed for the whole drop.",
        createdAt: now - 2 * 3600_000,
      },
    ],
    supports: [
      {
        id: nid("sup"),
        fromId: "rookie",
        creatorId: "c_nova",
        message: "I supported your stream. Stayed for the whole Warzone block.",
        createdAt: now - 3 * 3600_000,
      },
      {
        id: nid("sup"),
        fromId: "harbor",
        creatorId: "c_lina",
        message: "I supported your stream tonight. The creative code was worth it.",
        createdAt: now - 5 * 3600_000,
      },
    ],
    creators: [
      {
        id: "c_nova",
        name: "NovaStrike",
        platform: "Twitch",
        handle: "novastrike",
        focus: "Warzone",
        blurb: "Edge drops and squad comms. Chat picks the landing when the raid train shows up.",
        schedule: "Wed & Fri, 8pm GMT",
        link: "",
        official: true,
        supportedBy: ["lina", "harbor", "rookie"],
        nominatedBy: null,
        userId: "nova",
      },
      {
        id: "c_lina",
        name: "LinaDrops",
        platform: "TikTok",
        handle: "linadrops",
        focus: "Fortnite",
        blurb: "Short blocks, creative codes, ranked after. Leaves while the squad still likes each other.",
        schedule: "Tue & Thu, 7pm GMT",
        link: "",
        official: true,
        supportedBy: ["nova", "rookie"],
        nominatedBy: null,
        userId: "lina",
      },
      {
        id: "c_harbor",
        name: "HarborKid",
        platform: "Twitch",
        handle: "harborkid",
        focus: "Rebirth",
        blurb: "Teaches landings more than highlights. Will tell you to get off the roof.",
        schedule: "Weeknights, 9pm GMT",
        link: "",
        official: true,
        supportedBy: ["lina", "kite"],
        nominatedBy: null,
        userId: "harbor",
      },
      {
        id: "c_vice",
        name: "ViceCounty",
        platform: "YouTube",
        handle: "vicecounty",
        focus: "GTA VI",
        blurb: "Crew nights, car meets, and the photo spots worth driving to twice.",
        schedule: "Sat, 6pm GMT",
        link: "",
        official: true,
        supportedBy: ["kite", "harbor"],
        nominatedBy: null,
        userId: "vice",
      },
      {
        id: "c_kite",
        name: "KiteWire",
        platform: "Twitch",
        handle: "kitewire",
        focus: "Call of Duty 7",
        blurb: "Objective modes and a calm ranked climb. No loadout panic between deaths.",
        schedule: "Mon & Thu, 8:30pm GMT",
        link: "",
        official: true,
        supportedBy: ["nova"],
        nominatedBy: null,
        userId: "kite",
      },
      {
        id: "c_marble",
        name: "MarbleRun",
        platform: "YouTube",
        handle: "marblerun",
        focus: "Community clips",
        blurb: "Cuts member clips and art-board features into a Sunday watch.",
        schedule: "Sun afternoon GMT",
        link: "",
        official: true,
        supportedBy: ["vice", "lina", "night"],
        nominatedBy: null,
        userId: null,
      },
    ],
    livePings: [
      {
        id: nid("live"),
        userId: "nova",
        title: "Warzone — chat picks the drop",
        url: "",
        createdAt: now - 20 * 60_000,
      },
      {
        id: nid("live"),
        userId: "lina",
        title: "Fortnite creative, then ranked",
        url: "",
        createdAt: now - 5 * 60_000,
      },
    ],
    voice: [],
    voiceSignals: [],
    voiceNames: {},
    memberRequests: [],
    warnings: [],
    tickets: [],
    customBoards: [],
  };
}

function normalizeWarnings(raw: unknown): Warning[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const warning = item as Partial<Warning>;
    if (typeof warning.id !== "string" || typeof warning.userId !== "string" || typeof warning.reason !== "string") return [];
    return [
      {
        id: warning.id,
        userId: warning.userId,
        reason: warning.reason.slice(0, 160),
        fromId: typeof warning.fromId === "string" ? warning.fromId : "",
        createdAt: typeof warning.createdAt === "number" ? warning.createdAt : Date.now(),
        seenAt: typeof warning.seenAt === "number" ? warning.seenAt : 0,
      },
    ];
  });
}

function normalizeTickets(raw: unknown): Ticket[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const ticket = item as Ticket;
    if (typeof ticket.id !== "string" || typeof ticket.authorId !== "string" || typeof ticket.subject !== "string") return [];
    return [
      {
        id: ticket.id,
        authorId: ticket.authorId,
        subject: ticket.subject,
        body: typeof ticket.body === "string" ? ticket.body : "",
        status: ticket.status === "closed" ? "closed" : "open",
        createdAt: typeof ticket.createdAt === "number" ? ticket.createdAt : Date.now(),
        replies: Array.isArray(ticket.replies)
          ? ticket.replies.filter((reply) => reply && typeof reply.id === "string" && typeof reply.authorId === "string" && typeof reply.body === "string")
          : [],
      },
    ];
  });
}

function normalizeVoiceNames(raw: unknown) {
  const names: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return names;
  const saved = raw as Record<string, unknown>;
  for (const room of VOICE_ROOMS) {
    const value = saved[room.slug];
    if (typeof value !== "string") continue;
    const name = value.replace(/\s+/g, " ").trim().slice(0, 32);
    if (name.length >= 2 && name !== room.name) names[room.slug] = name;
  }
  return names;
}

function emptyDb(): DB {
  return {
    version: 1,
    users: [],
    sessions: [],
    threads: [],
    messages: [],
    artworks: [],
    clips: [],
    appreciations: [],
    supports: [],
    creators: [],
    livePings: [],
    voice: [],
    voiceSignals: [],
    voiceNames: {},
    memberRequests: [],
    warnings: [],
    tickets: [],
    customBoards: [],
  };
}

function recoveryMarker(current: string) {
  const next = process.env.WWG_RECOVER_PASSWORD;
  if (!next || next.length < 8 || next.length > 72) return current;
  return createHash("sha256").update(next).digest("hex");
}

function applyCreatorRecovery(db: DB, currentMarker: string) {
  const marker = recoveryMarker(currentMarker);
  if (!process.env.WWG_RECOVER_PASSWORD || marker === currentMarker) return { changed: false, marker: currentMarker };
  const creator = db.users.find((user) => user.role === "creator");
  if (!creator) return { changed: false, marker: currentMarker };
  creator.passwordHash = hashPassword(process.env.WWG_RECOVER_PASSWORD);
  creator.resetTokenHash = "";
  creator.resetExpires = 0;
  db.sessions = db.sessions.filter((session) => session.userId !== creator.id);
  if (!usesPostgres()) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(path.join(path.dirname(file), "recovery.marker"), marker);
  }
  return { changed: true, marker };
}

function fileRecoveryMarker() {
  const markerFile = path.join(path.dirname(file), "recovery.marker");
  return fs.existsSync(markerFile) ? fs.readFileSync(markerFile, "utf8") : "";
}

function writeDb(db: DB) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  const bak = `${file}.bak`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  if (fs.existsSync(file)) fs.copyFileSync(file, bak);
  if (fs.existsSync(file)) fs.rmSync(file);
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.copyFileSync(tmp, file);
    fs.rmSync(tmp, { force: true });
  }
}

function readRaw(): Partial<DB> | null {
  for (const candidate of [file, `${file}.bak`]) {
    if (!fs.existsSync(candidate)) continue;
    try {
      return JSON.parse(fs.readFileSync(candidate, "utf8")) as Partial<DB>;
    } catch {
      continue;
    }
  }
  return null;
}

function normalizeRole(role: string | undefined, id: string, username: string): Role {
  if (id === "u_1aaefc5306d2" || role === "creator") return "creator";
  if (role === "owner" || role === "co-owner" || role === "admin" || role === "moderator" || role === "member") return role;
  if (role === "staff") {
    if (id === "night" || username.toLowerCase() === "nightwatch") return "owner";
    if (id === "north" || username.toLowerCase() === "northdesk") return "admin";
    return "moderator";
  }
  return "member";
}

function normalize(raw: Partial<DB>): DB {
  const users = raw.users ?? [];
  const creators = (raw.creators ?? []).map((creator) => {
    const linked =
      creator.userId ??
      users.find(
        (user) =>
          user.username.toLowerCase() === creator.name.toLowerCase() ||
          user.username.toLowerCase() === creator.handle.toLowerCase(),
      )?.id ??
      null;
    return { ...creator, userId: linked, supportedBy: creator.supportedBy ?? [] };
  });
  return {
    version: 1,
    users: users.map((user) => ({
      ...user,
      role: normalizeRole(user.role, user.id, user.username ?? ""),
      banned: user.banned === true,
      streamer: user.streamer === true,
      recruiter: user.recruiter === true,
      headAdmin: user.headAdmin === true,
      eventOrganiser: user.eventOrganiser === true,
      vip: user.vip === true || (user.badges ?? []).includes("platinum-vip"),
      badges: [...new Set((user.badges ?? []).map((id) => (id === "neon-tag" ? "name-colour" : id === "highlight" ? "name-animate" : id)).filter((id) => id !== "recruit" && id !== "night-owl"))],
      nameColor: nameColorValue(user.nameColor),
      nameColor2: nameColorValue(user.nameColor2),
      nameAnimate: user.nameAnimate === true,
      rulesAcceptedAt: user.rulesAcceptedAt === 0 ? 0 : typeof user.rulesAcceptedAt === "number" && user.rulesAcceptedAt > 0 ? user.rulesAcceptedAt : user.joinedAt || Date.now(),
      channels: {
        twitch: user.channels?.twitch ?? "",
        kick: user.channels?.kick ?? "",
        youtube: user.channels?.youtube ?? "",
        tiktok: user.channels?.tiktok ?? "",
      } satisfies StreamChannels,
    })),
    sessions: raw.sessions ?? [],
    threads: (raw.threads ?? []).map((thread) => ({ ...thread, approved: thread.approved !== false })),
    messages: raw.messages ?? [],
    artworks: raw.artworks ?? [],
    clips: raw.clips ?? [],
    appreciations: raw.appreciations ?? [],
    supports: raw.supports ?? [],
    creators,
    livePings: raw.livePings ?? [],
    voice: raw.voice ?? [],
    voiceSignals: raw.voiceSignals ?? [],
    voiceNames: normalizeVoiceNames(raw.voiceNames),
    memberRequests: raw.memberRequests ?? [],
    warnings: normalizeWarnings(raw.warnings),
    tickets: normalizeTickets(raw.tickets),
    customBoards: normalizeCustomBoards(raw.customBoards),
    liveCheckedAt: typeof raw.liveCheckedAt === "number" ? raw.liveCheckedAt : 0,
  };
}

const BOARD_TONES = new Set(["red", "blue", "split", "cyan", "vice", "purple", "silver"]);

function normalizeCustomBoards(raw: unknown): CustomBoard[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const board = item as Partial<CustomBoard>;
    if (typeof board.slug !== "string" || !/^[a-z0-9-]{2,32}$/.test(board.slug)) return [];
    if (typeof board.name !== "string" || board.name.trim().length < 2) return [];
    const tone = BOARD_TONES.has(board.tone ?? "") ? board.tone : "silver";
    return [
      {
        slug: board.slug,
        name: board.name.trim().slice(0, 40),
        short: typeof board.short === "string" && board.short.trim() ? board.short.trim().slice(0, 8) : board.name.trim().slice(0, 8).toUpperCase(),
        blurb: typeof board.blurb === "string" ? board.blurb.slice(0, 180) : "",
        tone: tone as CustomBoard["tone"],
        place: board.place === "floor" ? "floor" : "board",
        createdAt: typeof board.createdAt === "number" ? board.createdAt : Date.now(),
      },
    ];
  });
}

function finishRead(raw: Partial<DB>, marker: string) {
  const db = normalize(raw);
  const recovery = applyCreatorRecovery(db, marker);
  const changed =
    recovery.changed ||
    (raw.users ?? []).some(
      (user, index) => user.role !== db.users[index]?.role || (user.streamer === true) !== (db.users[index]?.streamer === true),
    );
  return { db, changed, marker: recovery.marker };
}

function readDbFile(): DB {
  if (!fs.existsSync(file) && !fs.existsSync(`${file}.bak`)) {
    const db = process.env.WWG_DEMO === "1" ? seed() : emptyDb();
    writeDb(db);
    return db;
  }
  const raw = readRaw();
  if (!raw) throw new Error("The forum database could not be read. Restore data/forum.json.bak and start again.");
  const ready = finishRead(raw, fileRecoveryMarker());
  if (ready.changed) writeDb(ready.db);
  return ready.db;
}

function shouldWrite(result: object) {
  const failed = "error" in result && Boolean((result as { error?: string }).error);
  const skip = "skipWrite" in result && Boolean((result as { skipWrite?: boolean }).skipWrite);
  return !failed && !skip;
}

export async function readDb(): Promise<DB> {
  if (!usesPostgres()) return readDbFile();
  return withForumLock(async (state) => {
    const ready = finishRead(state.doc, state.marker);
    return { result: ready.db, doc: ready.changed ? ready.db : undefined, marker: ready.changed ? ready.marker : undefined };
  });
}

export async function needsSetup() {
  return (await readDb()).users.length === 0;
}

let queue: Promise<void> = Promise.resolve();

export function updateDb<T extends object>(fn: (db: DB) => T): Promise<T> {
  if (usesPostgres()) {
    return withForumLock(async (state) => {
      const ready = finishRead(state.doc, state.marker);
      const result = fn(ready.db);
      const write = shouldWrite(result);
      return { result, doc: write ? ready.db : undefined, marker: write ? ready.marker : undefined };
    });
  }
  const run = queue.then(() => {
    const db = readDbFile();
    const result = fn(db);
    if (shouldWrite(result)) writeDb(db);
    return result;
  });
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function emptyState(): ClientState {
  return {
    user: null,
    members: [],
    threads: [],
    messages: [],
    artworks: [],
    clips: [],
    appreciations: [],
    supports: [],
    creators: [],
    livePings: [],
    memberRequests: [],
    warnings: [],
    tickets: [],
    customBoards: [],
  };
}

export function toPublic(user: User) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    streamer: user.streamer === true,
    recruiter: user.recruiter === true,
    headAdmin: user.headAdmin === true,
    eventOrganiser: user.eventOrganiser === true,
    vip: user.vip === true,
    points: user.points,
    badges: user.badges,
    nameColor: nameColorValue(user.nameColor),
    nameColor2: nameColorValue(user.nameColor2),
    nameAnimate: user.nameAnimate === true,
    title: user.title,
    bio: user.bio,
    joinedAt: user.joinedAt,
    channels: user.channels ?? { ...EMPTY_CHANNELS },
    banned: user.banned === true,
  };
}

export function serialize(db: DB, userId: string): ClientState {
  const me = db.users.find((user) => user.id === userId);
  if (!me) return emptyState();
  const open = (me.rulesAcceptedAt ?? 0) > 0;
  const staffChat = canStaffChat(me);
  const ownersChat = hasFullAccess(me.role);
  return {
    user: { ...toPublic(me), email: me.email, rulesAccepted: open },
    members: open ? db.users.map(toPublic).sort((a, b) => a.username.localeCompare(b.username)) : [],
    threads: !open
      ? []
      : db.threads.filter((thread) => thread.approved !== false || thread.authorId === me.id || canModerate(me.role)),
    messages: open
      ? db.messages.filter((message) => {
          if (message.room === "staff") return staffChat;
          if (message.room === "owners") return ownersChat;
          return true;
        })
      : [],
    artworks: open ? db.artworks : [],
    clips: open ? db.clips : [],
    appreciations: open ? db.appreciations : [],
    supports: open ? db.supports : [],
    creators: open ? db.creators : [],
    livePings: open ? db.livePings : [],
    memberRequests: open && (hasFullAccess(me.role) || me.role === "admin") ? db.memberRequests : [],
    warnings: open ? db.warnings.filter((warning) => warning.userId === me.id && !warning.seenAt) : [],
    tickets: !open ? [] : canModerate(me.role) ? db.tickets : db.tickets.filter((ticket) => ticket.authorId === me.id),
    customBoards: open ? db.customBoards : [],
  };
}

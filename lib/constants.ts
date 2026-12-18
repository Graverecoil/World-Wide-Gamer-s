export const POINTS = {
  signup: 10,
  thread: 12,
  reply: 4,
  chat: 1,
  chatDailyCap: 20,
  art: 20,
  clip: 20,
  appreciation: 8,
  support: 5,
  live: 3,
  swear: 5,
  warning: 20,
} as const;

const BASE_COLOURS = [
  { id: "red", label: "Red", hex: "#ff4d6d" },
  { id: "pink", label: "Pink", hex: "#ff7ad9" },
  { id: "gold", label: "Gold", hex: "#ffd36a" },
  { id: "lime", label: "Lime", hex: "#b6f25c" },
  { id: "cyan", label: "Cyan", hex: "#3ee0ff" },
  { id: "blue", label: "Blue", hex: "#4d8dff" },
  { id: "purple", label: "Purple", hex: "#c49bff" },
  { id: "white", label: "White", hex: "#f4f7fb" },
] as const;

const SOLID_EXTRAS = [
  { id: "orange", label: "Orange", hex: "#ff8a1e" },
  { id: "coral", label: "Coral", hex: "#ff6a3d" },
  { id: "peach", label: "Peach", hex: "#ffb08a" },
  { id: "mint", label: "Mint", hex: "#3ddea0" },
  { id: "sky", label: "Sky", hex: "#7ec8ff" },
  { id: "lilac", label: "Lilac", hex: "#d8b4fe" },
] as const;

const TONE_EXTRAS = [
  { id: "teal", label: "Teal", hex: "#14d4b4" },
  { id: "aqua", label: "Aqua", hex: "#22d3ee" },
  { id: "indigo", label: "Indigo", hex: "#818cf8" },
  { id: "magenta", label: "Magenta", hex: "#e879f9" },
  { id: "lemon", label: "Lemon", hex: "#fde047" },
  { id: "slate", label: "Slate", hex: "#cbd5e1" },
] as const;

const ANIMATE_EXTRAS = [
  { id: "flame", label: "Flame", hex: "#ff5a1f" },
  { id: "ember", label: "Ember", hex: "#ffb020" },
  { id: "chartreuse", label: "Chartreuse", hex: "#c6ff3a" },
  { id: "aurora", label: "Aurora", hex: "#5cffc7" },
  { id: "royal", label: "Royal", hex: "#6d7cff" },
  { id: "pearl", label: "Pearl", hex: "#ffe7f1" },
] as const;

export const SOLID_COLOURS = [...BASE_COLOURS, ...SOLID_EXTRAS];
export const TONE_COLOURS = [...BASE_COLOURS, ...TONE_EXTRAS];
export const ANIMATE_COLOURS = [...BASE_COLOURS, ...ANIMATE_EXTRAS];
export const NAME_COLOURS = [...BASE_COLOURS, ...SOLID_EXTRAS, ...TONE_EXTRAS, ...ANIMATE_EXTRAS];

function colourIn(list: readonly { hex: string }[], value: string | null | undefined) {
  return list.some((color) => color.hex === value) ? value ?? "" : "";
}

export function nameColorValue(value: string | null | undefined) {
  return colourIn(NAME_COLOURS, value);
}

export function solidColorValue(value: string | null | undefined) {
  return colourIn(SOLID_COLOURS, value);
}

export function nameAnimatePair(first: string | null | undefined, second: string | null | undefined) {
  const start = colourIn(ANIMATE_COLOURS, first);
  const end = colourIn(ANIMATE_COLOURS, second);
  if (!start || !end || start === end) return null;
  return { start, end };
}

export function nameTonePair(first: string | null | undefined, second: string | null | undefined) {
  const start = colourIn(TONE_COLOURS, first);
  const end = colourIn(TONE_COLOURS, second);
  if (!start || !end || start === end) return null;
  return { start, end };
}

export const REWARDS = [
  {
    id: "name-colour",
    name: "Name colour",
    cost: 50,
    description: "Pick a colour for your username. It shows on your posts and in chat.",
    nameColor: true,
  },
  {
    id: "two-tone",
    name: "Two-tone name",
    cost: 100,
    description: "Pick two colours. Your username fades from one into the other.",
    twoTone: true,
  },
  {
    id: "name-animate",
    name: "Animated name",
    cost: 150,
    description: "Pick two colours. Your username shifts between them.",
    nameAnimate: true,
  },
  {
    id: "patron",
    name: "Creator Patron",
    cost: 160,
    description: "A badge for members who put their name behind other people.",
  },
  {
    id: "founders",
    name: "Founders Patch",
    cost: 240,
    description: "Metallic patch for members who stay. Equips the Founder title.",
    title: "Founder",
  },
  {
    id: "vanguard",
    name: "Vanguard Title",
    cost: 320,
    description: "Equips the title Vanguard beside your name.",
    title: "Vanguard",
  },
  {
    id: "platinum-vip",
    name: "Platinum Sparkle VIP",
    cost: 500,
    description: "A platinum VIP tag that sparkles beside your name. Cosmetic only. It does not post a live stream.",
    vip: true,
  },
] as const;

export const GOLD_VIP_BADGE = "gold-vip";

export function hasGoldVip(badges: string[] | null | undefined) {
  return badges?.includes(GOLD_VIP_BADGE) === true;
}

export type Reward = (typeof REWARDS)[number];

export function badgeLabel(id: string) {
  return REWARDS.find((reward) => reward.id === id)?.name ?? id;
}

export function shownBadges(badges: string[]) {
  return badges.filter((id) => id !== "platinum-vip" && id !== GOLD_VIP_BADGE && id !== "name-colour" && id !== "two-tone" && id !== "name-animate" && id !== "highlight" && id !== "neon-tag" && id !== "recruit" && id !== "night-owl");
}

export const BOARDS = [
  {
    slug: "bulletin",
    name: "Community Bulletin",
    short: "BULLETIN",
    blurb: "Staff notes, events, and anything the whole crew should still see tomorrow. Staff start the threads. Members can read and reply.",
    tone: "silver",
    group: null,
  },
  {
    slug: "warzone",
    name: "Warzone",
    short: "WARZONE",
    blurb: "Drop spots, contracts, and squad calls that survive the gulag.",
    tone: "blue",
    group: "cod",
  },
  {
    slug: "rebirth",
    name: "Rebirth",
    short: "REBIRTH",
    blurb: "Fast island fights, landings, and queues that start again immediately.",
    tone: "split",
    group: "cod",
  },
  {
    slug: "multiplayer",
    name: "Multiplayer",
    short: "MULTIPLAYER",
    blurb: "Core modes, ranked climbs, and the maps the crew is grinding.",
    tone: "red",
    group: "cod",
  },
  {
    slug: "cod7",
    name: "BO7",
    short: "BO7",
    blurb: "Black Ops 7. Loadouts, maps, and the nights you are actually playing.",
    tone: "red",
    group: "cod",
  },
  {
    slug: "fortnite",
    name: "Fortnite",
    short: "FORTNITE",
    blurb: "Ranked, creative codes, and party-up plans.",
    tone: "cyan",
    group: null,
  },
  {
    slug: "gta6",
    name: "GTA VI",
    short: "GTA VI",
    blurb: "Crews, car meets, photo spots, and night sessions.",
    tone: "vice",
    group: null,
  },
  {
    slug: "streamers",
    name: "Streamers",
    short: "STREAMERS",
    blurb: "Schedules, raids, and growth talk. Streamers post here straight away. Members cannot start a thread, and everyone can read and comment.",
    tone: "purple",
    group: null,
  },
  {
    slug: "events",
    name: "Events",
    short: "EVENTS",
    blurb: "Tournaments, community nights, and meetups. Event organisers post straight away. Members can read and comment.",
    tone: "silver",
    group: null,
  },
  {
    slug: "obs",
    name: "OBS",
    short: "OBS",
    blurb: "Scenes, sources, audio, and the settings that keep a stream from falling over.",
    tone: "cyan",
    group: "tech",
  },
  {
    slug: "twitch-help",
    name: "Twitch",
    short: "TWITCH",
    blurb: "Dashboard, raids, categories, and the bits of Twitch that do not behave.",
    tone: "purple",
    group: "tech",
  },
  {
    slug: "kick-help",
    name: "Kick",
    short: "KICK",
    blurb: "Kick setup, chat, and going live when the dashboard will not cooperate.",
    tone: "split",
    group: "tech",
  },
  {
    slug: "tiktok-help",
    name: "TikTok",
    short: "TIKTOK",
    blurb: "TikTok Live, overlays, and the phone or PC setup that will not connect.",
    tone: "cyan",
    group: "tech",
  },
  {
    slug: "youtube-help",
    name: "YouTube",
    short: "YOUTUBE",
    blurb: "YouTube Live, premieres, and the studio settings that will not go live.",
    tone: "red",
    group: "tech",
  },
  {
    slug: "streamelements",
    name: "StreamElements",
    short: "SE",
    blurb: "Overlays, alerts, bots, and the StreamElements pieces that stopped firing.",
    tone: "blue",
    group: "tech",
  },
  {
    slug: "streamlabs",
    name: "Streamlabs",
    short: "LABS",
    blurb: "Streamlabs Desktop, alerts, and the widgets that vanished mid-stream.",
    tone: "vice",
    group: "tech",
  },
  {
    slug: "aitum",
    name: "Aitum",
    short: "AITUM",
    blurb: "Aitum vertical, multistream, and the plugin settings that need a second pair of eyes.",
    tone: "red",
    group: "tech",
  },
  {
    slug: "tikfinity",
    name: "TikFinity",
    short: "TIKFIN",
    blurb: "TikFinity overlays, gifts, and the link between TikTok Live and OBS.",
    tone: "cyan",
    group: "tech",
  },
] as const;

export const ROOMS = [
  { slug: "general", name: "Global Lobby", blurb: "Text only. Anything the crew is on tonight.", staffOnly: false, ownersOnly: false, group: null },
  { slug: "lfg", name: "Looking for Group", blurb: "Text only. Platform, region, and what you are running.", staffOnly: false, ownersOnly: false, group: null },
  { slug: "warzone", name: "Warzone", blurb: "Text only. Drops, rotations, and who has the UAV.", staffOnly: false, ownersOnly: false, group: "cod" },
  { slug: "rebirth", name: "Rebirth", blurb: "Text only. Fast island, typed chat.", staffOnly: false, ownersOnly: false, group: "cod" },
  { slug: "multiplayer", name: "Multiplayer", blurb: "Text only. Core modes and ranked.", staffOnly: false, ownersOnly: false, group: "cod" },
  { slug: "cod7", name: "BO7", blurb: "Text only. Black Ops 7.", staffOnly: false, ownersOnly: false, group: "cod" },
  { slug: "fortnite", name: "Fortnite", blurb: "Text only. Party up and share the drop.", staffOnly: false, ownersOnly: false, group: null },
  { slug: "gta6", name: "GTA VI", blurb: "Text only. Crews, cars, and night sessions.", staffOnly: false, ownersOnly: false, group: null },
  { slug: "streamers", name: "Streamer Lounge", blurb: "Text only. Raids, schedules, and go-live pings. The streamer tag is required to post. Owners, co-owners, and the site creator can post here too.", staffOnly: false, ownersOnly: false, group: null },
  { slug: "staff", name: "Staff chat", blurb: "Text only. Every tag except members.", staffOnly: true, ownersOnly: false, group: null },
  { slug: "owners", name: "Owners chat", blurb: "Text only. Owners, co-owners, and the site creator.", staffOnly: false, ownersOnly: true, group: null },
] as const;

function voiceSet(group: string, prefix: string, blurb: string) {
  return [1, 2, 3].map((slot) => ({
    slug: `${prefix}-${slot}`,
    name: `Channel ${slot}`,
    group,
    blurb,
    staffOnly: false as const,
    ownersOnly: false as const,
  }));
}

export const VOICE_ROOMS = [
  { slug: "chitchat", name: "Members Chitchat", group: "Community", blurb: "Hang out and talk. No game required.", staffOnly: false, ownersOnly: false },
  ...voiceSet("Call of Duty BO7", "bo7", "Squad voice for Black Ops 7."),
  ...voiceSet("Rebirth", "rebirth", "Rebirth voice. Land, fight, queue again."),
  ...voiceSet("Warzone", "warzone", "Warzone voice for drops and rotations."),
  ...voiceSet("GTA VI", "gta6", "GTA VI voice for crews and night sessions."),
  ...voiceSet("Fortnite", "fortnite", "Fortnite voice for the party."),
  { slug: "staff-voice", name: "Staff Voice", group: "Staff", blurb: "Owners and admins.", staffOnly: true, ownersOnly: false },
  { slug: "owners-voice", name: "Owners Voice", group: "Owners", blurb: "Owners, co-owners, and the site creator.", staffOnly: false, ownersOnly: true },
] as const;

export const PLATFORMS = ["Twitch", "TikTok", "YouTube", "Kick"] as const;

export const CLIP_GAMES = [
  ...BOARDS.filter((board) => board.slug !== "bulletin" && board.slug !== "events" && board.group !== "tech").map((board) => ({
    slug: board.slug,
    name: board.name,
  })),
  { slug: "other", name: "Other / variety" },
];

export function boardBySlug(slug: string) {
  return BOARDS.find((board) => board.slug === slug) ?? null;
}

type NameEdit = { key: string; name: string; hidden?: boolean };

function editedName(edits: NameEdit[], key: string, fallback: string) {
  const name = edits.find((item) => item.key === key)?.name?.trim() ?? "";
  return name.length >= 2 ? name : fallback;
}

export function resolveBoard(
  slug: string,
  custom: { slug: string; name: string; short: string; blurb: string; tone: string; place?: "board" | "floor" }[] = [],
  edits: NameEdit[] = [],
) {
  if (edits.some((item) => item.key === `board:${slug}` && item.hidden)) return null;
  const built = boardBySlug(slug);
  if (built) return { ...built, name: editedName(edits, `board:${built.slug}`, built.name) };
  const extra = custom.find((board) => board.slug === slug);
  if (!extra) return null;
  return { slug: extra.slug, name: extra.name, short: extra.short, blurb: extra.blurb, tone: extra.tone, group: null, place: extra.place ?? "board" };
}

export function boardLabel(slug: string, custom: { slug: string; name: string }[] = [], edits: NameEdit[] = []) {
  const built = boardBySlug(slug);
  if (built) return editedName(edits, `board:${slug}`, built.name);
  return custom.find((board) => board.slug === slug)?.name ?? "Board";
}

export function roomBySlug(slug: string) {
  return ROOMS.find((room) => room.slug === slug) ?? null;
}

export function voiceBySlug(slug: string) {
  return VOICE_ROOMS.find((room) => room.slug === slug) ?? null;
}

export function voiceLabel(room: { slug: string; name: string }, names?: Record<string, string> | null) {
  const custom = names?.[room.slug];
  if (typeof custom === "string") {
    const name = custom.replace(/\s+/g, " ").trim();
    if (name.length >= 2) return name;
  }
  return room.name;
}

export function voiceTitle(room: (typeof VOICE_ROOMS)[number], names?: Record<string, string> | null) {
  const name = voiceLabel(room, names);
  if (room.group === "Community" || room.group === "Staff" || room.group === "Owners") return name;
  return `${room.group} · ${name}`;
}

export function voiceGroups() {
  const groups: { name: string; rooms: (typeof VOICE_ROOMS)[number][] }[] = [];
  for (const room of VOICE_ROOMS) {
    const existing = groups.find((group) => group.name === room.group);
    if (existing) existing.rooms.push(room);
    else groups.push({ name: room.group, rooms: [room] });
  }
  return groups;
}

export const WARNING_REASONS = [
  { id: "harassment", label: "Harassment, slurs, or piling on" },
  { id: "threats", label: "Threats or posting private information" },
  { id: "cheats", label: "Cheats, hacks, exploits, or boosting" },
  { id: "spam", label: "Spam or advertising" },
  { id: "nsfw", label: "NSFW or sexual content" },
  { id: "stolen", label: "Stolen artwork or clips" },
  { id: "farming", label: "Farming points or breaking the rewards rules" },
  { id: "rooms", label: "Breaking the board or chat rules" },
] as const;

export const RULES = [
  {
    title: "The door",
    paragraphs: [
      "World Wide Gamers is a members' forum. You can read these rules before you join. New accounts are members. Boards, chat, voice, artwork, clips, rewards, and the staff room stay closed until you have read these rules and agreed.",
      "The floors are Call of Duty (Warzone, Rebirth, Multiplayer, and BO7), Fortnite, GTA VI, Streamers, and Events, plus the community bulletin. Tech help is its own floor: OBS, Twitch, Kick, TikTok, YouTube, StreamElements, Streamlabs, Aitum, and TikFinity. Ask on the tool you are stuck on.",
    ],
  },
  {
    title: "Membership",
    paragraphs: [
      "Use your own login. One person, one account. Your username is how the crew knows you, so pick something you can say out loud on a stream.",
      "You should be 13 or older. Staff can close accounts that break these rules or that exist only to bother people.",
      "If you need a word with an admin or an owner, open a ticket. It stays between you and the people who can act on it.",
    ],
  },
  {
    title: "How we treat people",
    paragraphs: [
      "Talk to people the way you want a lobby to talk to you. No slurs, harassment, sexual comments, or piling on. Disagree about the game, not about someone's right to be here.",
      "No threats, no doxxing, and no posting anyone's private information, including addresses, phone numbers, or private messages.",
    ],
  },
  {
    title: "Fair play",
    paragraphs: [
      "No cheats, hacks, exploits, account selling, boosting services, or links that push them. A normal match is welcome. A shop for cheating is not.",
      "If a post is mostly an advertisement, staff will remove it. Say what you play before you say what you sell.",
    ],
  },
  {
    title: "Bulletin boards",
    paragraphs: [
      "Boards keep the posts that should still be here tomorrow. Stay roughly on the board you picked. Put a live squad-up in a chat room, or mark it clearly if it has to live on a board. Anyone can start a thread on the boards and floors, except the streamers board and the events floor. Members cannot start a thread on streamers. Event organisers start the threads on events, and members can comment. The community bulletin, staff chat, owners chat, staff voice, and owners voice stay staff areas. A new thread stays hidden until an owner, a co-owner, or an admin approves it, unless a streamer posts on the streamers board or an event organiser posts on the events floor. Then members can read it and reply.",
      "Do not spam the same thread, and do not bump a conversation with an empty reply. Search the board before you open a twin of a post from this morning.",
    ],
  },
  {
    title: "Chat rooms",
    paragraphs: [
      "Chat rooms are text only. There is a global lobby, looking-for-group, Call of Duty rooms for Warzone, Rebirth, Multiplayer, and BO7, plus Fortnite, GTA VI, a streamer lounge, staff chat, and owners chat. No microphones in these rooms.",
      "Voice chat is its own floor. Call of Duty BO7, Rebirth, Warzone, GTA VI, and Fortnite each have three voice channels. Members Chitchat is open to the crew. Staff Voice is for owners and admins. Owners Voice is for owners, co-owners, and the site creator.",
      "No spam, no scam links, and no NSFW. Staff chat is open to every tag except members. Owners chat is for owners, co-owners, and the site creator. Staff Voice is for owners and admins. Owners Voice is only for owners, co-owners, and the site creator. What you type is visible to the people allowed in that room.",
    ],
  },
  {
    title: "Streamers and supported streams",
    paragraphs: [
      "The streamer floor is for schedules, raids, and live pings. Post a window people can actually meet, not a new time every hour. The site creator, an owner, or a co-owner gives the streamer tag and the gold VIP tag. A member with the streamer tag can post a live link on the streamers floor. That tag does not post a stream on its own. A member with the VIP tag is posted there automatically when they go live on Twitch. A message in the streamer lounge needs the streamer tag, unless you are an owner, a co-owner, or the site creator. A streamer can start a thread on the streamers board without waiting. Members cannot start a thread there. Everyone else can still read and comment. Add your Twitch, Kick, YouTube, and TikTok channels when you join.",
      "Supported stream is where any tag posts which streamer they supported. Pick a member who has the streamer tag. Nominate people who show up with respect. Do not pretend to be a creator you are not.",
    ],
  },
  {
    title: "Appreciation, artwork, and clips",
    paragraphs: [
      "Appreciation is where a member with the streamer tag thanks the members who supported their live stream. Say it plainly. It is a thank-you, not a trade.",
      "Any member can post a clip from YouTube, Twitch, Kick, or TikTok. Post artwork and clips you made, or that you have permission to share. Credit other people. No stolen art, no gore posted for shock, and no sexual content.",
    ],
  },
  {
    title: "Member rewards",
    paragraphs: [
      "Points come from taking part: threads, replies, chat, art, clips, shoutouts, and supporting creators. Swearing in something you post costs 5 points. A warning from staff costs 20 points. Points buy badges, titles, a name colour, a two-tone name, an animated name, and a cosmetic platinum VIP tag inside this forum.",
      "Points are not cash, they have no value outside World Wide Gamers, and staff can remove points or badges gained by farming or breaking the rules.",
    ],
  },
  {
    title: "Staff",
    paragraphs: [
      "The site creator built the forum and has full permissions. Owner and co-owner have those same permissions. Those three can start a thread and comment anywhere on the forum, including staff areas and the streamer lounge. The site creator rank stays with the builder. The site creator and anyone with the owner tag can give that tag to a member. Recruiter, head admin, event organiser, streamer, and VIP are tags the site creator, an owner, or a co-owner can give. The VIP tag is gold. It posts a member's Twitch stream on the streamers floor when they go live. It does not open staff chat. Those same ranks can add a board or a floor from staff ops. Staff chat is for every rank above member, and for recruiter, head admin, and event organiser. Owners chat stays with owners, co-owners, and the site creator. An admin can edit and remove threads and comments. Banning or removing a member needs the site creator, an owner, or a co-owner. A moderator can enter staff chat and has no other tools. Members can read bulletin threads and reply.",
      "If you disagree with a removal, reply calmly on the community bulletin. Do not turn a chat room into the appeal.",
    ],
  },
  {
    title: "Enforcement",
    paragraphs: [
      "A first miss might be a removed post and a plain warning. A warning costs 20 points. Swearing in something you post costs 5 points. Repeated breaks, or a serious one, can lock the account.",
      "Hate, threats, sexual content involving minors, and doxxing are removed immediately and the account goes with them.",
    ],
  },
] as const;

export type Role = "member" | "moderator" | "admin" | "owner" | "co-owner" | "creator";

export function hasFullAccess(role: string | null | undefined) {
  return role === "owner" || role === "co-owner" || role === "creator";
}

export function isStaff(role: string | null | undefined) {
  return hasFullAccess(role) || role === "admin" || role === "moderator";
}

export function canStaffChat(user: { role?: string | null; recruiter?: boolean; headAdmin?: boolean; eventOrganiser?: boolean } | null | undefined) {
  if (!user) return false;
  if (user.role && user.role !== "member") return true;
  return user.recruiter === true || user.headAdmin === true || user.eventOrganiser === true;
}

export function canModerate(role: string | null | undefined) {
  return hasFullAccess(role) || role === "admin";
}

export function roleLabel(role: string | null | undefined) {
  if (role === "creator") return "Site Creator";
  if (role === "owner") return "Owner";
  if (role === "co-owner") return "Co-owner";
  if (role === "admin") return "Admin";
  if (role === "moderator") return "Moderator";
  return "Member";
}

export type StreamChannels = {
  twitch: string;
  kick: string;
  youtube: string;
  tiktok: string;
};

export type LivePlatform = "Twitch" | "Kick" | "YouTube" | "TikTok";

export type User = {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  role: Role;
  streamer: boolean;
  recruiter: boolean;
  headAdmin: boolean;
  eventOrganiser: boolean;
  vip: boolean;
  points: number;
  badges: string[];
  nameColor: string;
  nameColor2: string;
  nameAnimate: boolean;
  title: string;
  bio: string;
  joinedAt: number;
  chatDay: string;
  chatEarned: number;
  liveDay: string;
  channels: StreamChannels;
  banned?: boolean;
  rulesAcceptedAt?: number;
  resetTokenHash?: string;
  resetExpires?: number;
  lastSeenAt?: number;
};

export type PublicUser = {
  id: string;
  username: string;
  role: Role;
  streamer: boolean;
  recruiter: boolean;
  headAdmin: boolean;
  eventOrganiser: boolean;
  vip: boolean;
  points: number;
  badges: string[];
  nameColor: string;
  nameColor2: string;
  nameAnimate: boolean;
  title: string;
  bio: string;
  joinedAt: number;
  channels: StreamChannels;
  banned?: boolean;
};

export type SessionUser = PublicUser & { email: string; rulesAccepted: boolean };

export type Session = {
  token: string;
  userId: string;
  createdAt: number;
};

export type Reply = {
  id: string;
  authorId: string;
  body: string;
  createdAt: number;
};

export type Thread = {
  id: string;
  board: string;
  title: string;
  body: string;
  authorId: string;
  createdAt: number;
  pinned: boolean;
  approved: boolean;
  replies: Reply[];
};

export type ChatMessage = {
  id: string;
  room: string;
  authorId: string;
  body: string;
  createdAt: number;
};

export type Artwork = {
  id: string;
  authorId: string;
  title: string;
  caption: string;
  image: string;
  createdAt: number;
  likes: string[];
};

export type Clip = {
  id: string;
  authorId: string;
  title: string;
  game: string;
  url: string;
  caption: string;
  createdAt: number;
  likes: string[];
};

export type Appreciation = {
  id: string;
  fromId: string;
  toId?: string;
  toName: string;
  message: string;
  createdAt: number;
};

export type SupportNote = {
  id: string;
  fromId: string;
  creatorId: string;
  message: string;
  createdAt: number;
};

export type VoiceSeat = {
  userId: string;
  room: string;
  muted: boolean;
  seenAt: number;
};

export type VoiceSignal = {
  id: string;
  room: string;
  fromId: string;
  toId: string;
  data: string;
  createdAt: number;
};

export type Creator = {
  id: string;
  name: string;
  platform: string;
  handle: string;
  focus: string;
  blurb: string;
  schedule: string;
  link: string;
  official: boolean;
  supportedBy: string[];
  nominatedBy: string | null;
  userId: string | null;
};

export type LivePing = {
  id: string;
  userId: string;
  title: string;
  url: string;
  createdAt: number;
  auto?: boolean;
  platform?: LivePlatform;
};

export type TicketReply = {
  id: string;
  authorId: string;
  body: string;
  createdAt: number;
};

export type Ticket = {
  id: string;
  authorId: string;
  subject: string;
  body: string;
  status: "open" | "closed";
  createdAt: number;
  replies: TicketReply[];
};

export type CatalogEdit = {
  key: string;
  name: string;
  hidden: boolean;
};

export type CustomBoard = {
  slug: string;
  name: string;
  short: string;
  blurb: string;
  tone: "red" | "blue" | "split" | "cyan" | "vice" | "purple" | "silver";
  place: "board" | "floor";
  createdAt: number;
};

export type MemberRequest = {
  id: string;
  kind: "ban" | "remove";
  targetId: string;
  fromId: string;
  reason: string;
  createdAt: number;
};

export type Warning = {
  id: string;
  userId: string;
  reason: string;
  fromId: string;
  createdAt: number;
  seenAt: number;
};

export type MentionPing = {
  id: string;
  userId: string;
  fromId: string;
  fromName: string;
  text: string;
  href: string;
  createdAt: number;
  seenAt: number;
};

export type DB = {
  version: number;
  users: User[];
  sessions: Session[];
  threads: Thread[];
  messages: ChatMessage[];
  artworks: Artwork[];
  clips: Clip[];
  appreciations: Appreciation[];
  supports: SupportNote[];
  creators: Creator[];
  livePings: LivePing[];
  voice: VoiceSeat[];
  voiceSignals: VoiceSignal[];
  voiceNames: Record<string, string>;
  memberRequests: MemberRequest[];
  warnings: Warning[];
  pings: MentionPing[];
  tickets: Ticket[];
  customBoards: CustomBoard[];
  catalogEdits: CatalogEdit[];
  liveCheckedAt?: number;
};

export type ClientState = {
  user: SessionUser | null;
  members: PublicUser[];
  threads: Thread[];
  messages: ChatMessage[];
  artworks: Artwork[];
  clips: Clip[];
  appreciations: Appreciation[];
  supports: SupportNote[];
  creators: Creator[];
  livePings: LivePing[];
  memberRequests: MemberRequest[];
  warnings: Warning[];
  pings: MentionPing[];
  tickets: Ticket[];
  customBoards: CustomBoard[];
  catalogEdits: CatalogEdit[];
  onlineCount: number;
};

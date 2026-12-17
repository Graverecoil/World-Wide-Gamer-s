-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "site_meta" (
    "id" INTEGER NOT NULL,
    "live_checked_at" BIGINT NOT NULL DEFAULT 0,
    "recovery_marker" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "site_meta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "streamer" BOOLEAN NOT NULL DEFAULT false,
    "recruiter" BOOLEAN NOT NULL DEFAULT false,
    "head_admin" BOOLEAN NOT NULL DEFAULT false,
    "event_organiser" BOOLEAN NOT NULL DEFAULT false,
    "vip" BOOLEAN NOT NULL DEFAULT false,
    "points" INTEGER NOT NULL DEFAULT 0,
    "badges" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "name_color" TEXT NOT NULL DEFAULT '',
    "name_color_2" TEXT NOT NULL DEFAULT '',
    "name_animate" BOOLEAN NOT NULL DEFAULT false,
    "title" TEXT NOT NULL DEFAULT '',
    "bio" TEXT NOT NULL DEFAULT '',
    "joined_at" BIGINT NOT NULL,
    "chat_day" TEXT NOT NULL DEFAULT '',
    "chat_earned" INTEGER NOT NULL DEFAULT 0,
    "live_day" TEXT NOT NULL DEFAULT '',
    "twitch" TEXT NOT NULL DEFAULT '',
    "kick" TEXT NOT NULL DEFAULT '',
    "youtube" TEXT NOT NULL DEFAULT '',
    "tiktok" TEXT NOT NULL DEFAULT '',
    "banned" BOOLEAN NOT NULL DEFAULT false,
    "rules_accepted_at" BIGINT NOT NULL DEFAULT 0,
    "reset_token_hash" TEXT NOT NULL DEFAULT '',
    "reset_expires" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "threads" (
    "id" TEXT NOT NULL,
    "board" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "approved" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "replies" (
    "id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artworks" (
    "id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "artworks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "artwork_likes" (
    "artwork_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "artwork_likes_pkey" PRIMARY KEY ("artwork_id","user_id")
);

-- CreateTable
CREATE TABLE "clips" (
    "id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "clips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clip_likes" (
    "clip_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "clip_likes_pkey" PRIMARY KEY ("clip_id","user_id")
);

-- CreateTable
CREATE TABLE "appreciations" (
    "id" TEXT NOT NULL,
    "from_id" TEXT NOT NULL,
    "to_id" TEXT NOT NULL DEFAULT '',
    "to_name" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "appreciations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_notes" (
    "id" TEXT NOT NULL,
    "from_id" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "support_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creators" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "focus" TEXT NOT NULL,
    "blurb" TEXT NOT NULL,
    "schedule" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "official" BOOLEAN NOT NULL DEFAULT false,
    "nominated_by" TEXT NOT NULL DEFAULT '',
    "user_id" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "creators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_supports" (
    "creator_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "creator_supports_pkey" PRIMARY KEY ("creator_id","user_id")
);

-- CreateTable
CREATE TABLE "live_pings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,
    "auto" BOOLEAN NOT NULL DEFAULT false,
    "platform" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "live_pings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voice_seats" (
    "user_id" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "muted" BOOLEAN NOT NULL DEFAULT false,
    "seen_at" BIGINT NOT NULL,

    CONSTRAINT "voice_seats_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "voice_signals" (
    "id" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "from_id" TEXT NOT NULL,
    "to_id" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "voice_signals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voice_room_names" (
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "voice_room_names_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "member_requests" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "from_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "member_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warnings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "from_id" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,
    "seen_at" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "warnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_replies" (
    "id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "ticket_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_boards" (
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "short" TEXT NOT NULL,
    "blurb" TEXT NOT NULL,
    "tone" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,

    CONSTRAINT "custom_boards_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "auth_limits" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "reset_at" BIGINT NOT NULL,

    CONSTRAINT "auth_limits_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "threads_board_idx" ON "threads"("board");

-- CreateIndex
CREATE INDEX "threads_author_id_idx" ON "threads"("author_id");

-- CreateIndex
CREATE INDEX "replies_thread_id_idx" ON "replies"("thread_id");

-- CreateIndex
CREATE INDEX "chat_messages_room_idx" ON "chat_messages"("room");

-- CreateIndex
CREATE INDEX "artworks_author_id_idx" ON "artworks"("author_id");

-- CreateIndex
CREATE INDEX "clips_author_id_idx" ON "clips"("author_id");

-- CreateIndex
CREATE INDEX "appreciations_from_id_idx" ON "appreciations"("from_id");

-- CreateIndex
CREATE INDEX "support_notes_creator_id_idx" ON "support_notes"("creator_id");

-- CreateIndex
CREATE INDEX "live_pings_user_id_idx" ON "live_pings"("user_id");

-- CreateIndex
CREATE INDEX "voice_seats_room_idx" ON "voice_seats"("room");

-- CreateIndex
CREATE INDEX "voice_signals_to_id_idx" ON "voice_signals"("to_id");

-- CreateIndex
CREATE INDEX "member_requests_target_id_idx" ON "member_requests"("target_id");

-- CreateIndex
CREATE INDEX "warnings_user_id_idx" ON "warnings"("user_id");

-- CreateIndex
CREATE INDEX "tickets_author_id_idx" ON "tickets"("author_id");

-- CreateIndex
CREATE INDEX "ticket_replies_ticket_id_idx" ON "ticket_replies"("ticket_id");

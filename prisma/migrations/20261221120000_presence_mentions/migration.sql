-- AlterTable
ALTER TABLE "users" ADD COLUMN "last_seen_at" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "mention_pings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "from_id" TEXT NOT NULL,
    "from_name" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    "created_at" BIGINT NOT NULL,
    "seen_at" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "mention_pings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mention_pings_user_id_idx" ON "mention_pings"("user_id");

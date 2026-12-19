-- Extension cần thiết cho gen_random_uuid() trên mọi phiên bản PostgreSQL
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('PLAYER', 'OWNER', 'ADMIN');

-- CreateEnum
CREATE TYPE "account_status" AS ENUM ('ACTIVE', 'LOCKED');

-- CreateEnum
CREATE TYPE "skill_level" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'ANY');

-- CreateEnum
CREATE TYPE "venue_status" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "court_status" AS ENUM ('ACTIVE', 'MAINTENANCE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "day_type" AS ENUM ('WEEKDAY', 'WEEKEND');

-- CreateEnum
CREATE TYPE "price_rate_type" AS ENUM ('NORMAL', 'PEAK');

-- CreateEnum
CREATE TYPE "booking_status" AS ENUM ('HOLD', 'PENDING_CONFIRMATION', 'CONFIRMED', 'REJECTED', 'EXPIRED', 'CANCELLED', 'COMPLETED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('UNPAID', 'PAID_AT_VENUE');

-- CreateEnum
CREATE TYPE "booking_type" AS ENUM ('SINGLE', 'RECURRING');

-- CreateEnum
CREATE TYPE "history_actor_type" AS ENUM ('PLAYER', 'OWNER', 'ADMIN', 'SYSTEM');

-- CreateEnum
CREATE TYPE "match_status" AS ENUM ('OPEN', 'FULL', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "match_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "role" "user_role" NOT NULL DEFAULT 'PLAYER',
    "account_status" "account_status" NOT NULL DEFAULT 'ACTIVE',
    "skill_level" "skill_level",
    "no_show_count" INTEGER NOT NULL DEFAULT 0,
    "restricted_until" TIMESTAMPTZ(6),
    "elo_rating" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "user_agent" VARCHAR(255),
    "ip_address" VARCHAR(45),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "replaced_by_token_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venues" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "address" VARCHAR(255) NOT NULL,
    "district" VARCHAR(100) NOT NULL,
    "city" VARCHAR(100) NOT NULL DEFAULT 'Hà Nội',
    "phone" VARCHAR(20) NOT NULL,
    "description" TEXT,
    "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "auto_confirm" BOOLEAN NOT NULL DEFAULT false,
    "status" "venue_status" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "rejection_reason" VARCHAR(255),
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "avg_rating" DECIMAL(3,2),
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "venue_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "sport_type" VARCHAR(30) NOT NULL DEFAULT 'BADMINTON',
    "surface_type" VARCHAR(50),
    "is_indoor" BOOLEAN NOT NULL DEFAULT true,
    "status" "court_status" NOT NULL DEFAULT 'ACTIVE',
    "display_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "courts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operating_hours" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "venue_id" UUID NOT NULL,
    "day_of_week" SMALLINT NOT NULL,
    "open_time" TIME(0) NOT NULL,
    "close_time" TIME(0) NOT NULL,
    "is_closed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operating_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "venue_id" UUID NOT NULL,
    "court_id" UUID,
    "day_type" "day_type" NOT NULL,
    "rate_type" "price_rate_type" NOT NULL,
    "start_time" TIME(0) NOT NULL,
    "end_time" TIME(0) NOT NULL,
    "hourly_price" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_code" VARCHAR(24) NOT NULL,
    "player_id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "court_id" UUID NOT NULL,
    "play_date" DATE NOT NULL,
    "start_time" TIME(0) NOT NULL,
    "end_time" TIME(0) NOT NULL,
    "play_start_at" TIMESTAMPTZ(6) NOT NULL,
    "play_end_at" TIMESTAMPTZ(6) NOT NULL,
    "slot_count" SMALLINT NOT NULL,
    "status" "booking_status" NOT NULL DEFAULT 'HOLD',
    "payment_status" "payment_status" NOT NULL DEFAULT 'UNPAID',
    "total_price" INTEGER NOT NULL,
    "deposit_amount" INTEGER NOT NULL DEFAULT 0,
    "paid_amount" INTEGER NOT NULL DEFAULT 0,
    "hold_expires_at" TIMESTAMPTZ(6),
    "confirm_expires_at" TIMESTAMPTZ(6),
    "submitted_at" TIMESTAMPTZ(6),
    "confirmed_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "rejected_reason" VARCHAR(255),
    "cancelled_by_user_id" UUID,
    "cancelled_by_role" "user_role",
    "cancel_reason" VARCHAR(255),
    "cancelled_at" TIMESTAMPTZ(6),
    "player_note" VARCHAR(500),
    "booking_type" "booking_type" NOT NULL DEFAULT 'SINGLE',
    "recurring_series_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_slots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "court_id" UUID NOT NULL,
    "play_date" DATE NOT NULL,
    "slot_start_time" TIME(0) NOT NULL,
    "slot_end_time" TIME(0) NOT NULL,
    "rate_type" "price_rate_type" NOT NULL,
    "slot_price" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_status_histories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "from_status" "booking_status",
    "to_status" "booking_status" NOT NULL,
    "actor_id" UUID,
    "actor_type" "history_actor_type" NOT NULL,
    "reason" VARCHAR(255),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_posts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "host_user_id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "court_id" UUID NOT NULL,
    "play_date" DATE NOT NULL,
    "start_time" TIME(0) NOT NULL,
    "end_time" TIME(0) NOT NULL,
    "play_start_at" TIMESTAMPTZ(6) NOT NULL,
    "needed_players" SMALLINT NOT NULL,
    "current_joined" SMALLINT NOT NULL DEFAULT 0,
    "skill_level" "skill_level" NOT NULL DEFAULT 'ANY',
    "cost_per_player" INTEGER,
    "description" VARCHAR(500),
    "status" "match_status" NOT NULL DEFAULT 'OPEN',
    "closed_at" TIMESTAMPTZ(6),
    "cancelled_reason" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "match_post_id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "requester_skill_level" "skill_level" NOT NULL,
    "message" VARCHAR(300),
    "status" "match_request_status" NOT NULL DEFAULT 'PENDING',
    "withdraw_count" SMALLINT NOT NULL DEFAULT 0,
    "response_reason" VARCHAR(255),
    "responded_by" UUID,
    "responded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "no_show_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "recorded_by" UUID NOT NULL,
    "note" VARCHAR(255),
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "no_show_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_users_email" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "uq_refresh_tokens_hash" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_venues_owner" ON "venues"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_courts_venue_name" ON "courts"("venue_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "uq_operating_hours_venue_dow" ON "operating_hours"("venue_id", "day_of_week");

-- CreateIndex
CREATE INDEX "idx_price_rules_lookup" ON "price_rules"("venue_id", "day_type", "court_id", "start_time");

-- CreateIndex
CREATE UNIQUE INDEX "uq_bookings_code" ON "bookings"("booking_code");

-- CreateIndex
CREATE INDEX "idx_bookings_venue_status_date" ON "bookings"("venue_id", "status", "play_date" DESC);

-- CreateIndex
CREATE INDEX "idx_bookings_player_created" ON "bookings"("player_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_booking_slots_court_date_time" ON "booking_slots"("court_id", "play_date", "slot_start_time");

-- CreateIndex
CREATE UNIQUE INDEX "uq_booking_slots_booking_slot" ON "booking_slots"("booking_id", "slot_start_time");

-- CreateIndex
CREATE INDEX "idx_booking_status_histories_booking_time" ON "booking_status_histories"("booking_id", "created_at" ASC);

-- CreateIndex
CREATE INDEX "idx_match_requests_post_status" ON "match_requests"("match_post_id", "status", "created_at" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_match_requests_post_requester" ON "match_requests"("match_post_id", "requester_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_no_show_records_booking" ON "no_show_records"("booking_id");

-- CreateIndex
CREATE INDEX "idx_no_show_records_user_time" ON "no_show_records"("user_id", "recorded_at" DESC);

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_replaced_by_token_id_fkey" FOREIGN KEY ("replaced_by_token_id") REFERENCES "refresh_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venues" ADD CONSTRAINT "venues_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venues" ADD CONSTRAINT "venues_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courts" ADD CONSTRAINT "courts_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "operating_hours" ADD CONSTRAINT "operating_hours_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_rules" ADD CONSTRAINT "price_rules_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_rules" ADD CONSTRAINT "price_rules_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_cancelled_by_user_id_fkey" FOREIGN KEY ("cancelled_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_slots" ADD CONSTRAINT "booking_slots_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_slots" ADD CONSTRAINT "booking_slots_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_slots" ADD CONSTRAINT "booking_slots_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_histories" ADD CONSTRAINT "booking_status_histories_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_histories" ADD CONSTRAINT "booking_status_histories_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_posts" ADD CONSTRAINT "match_posts_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_posts" ADD CONSTRAINT "match_posts_host_user_id_fkey" FOREIGN KEY ("host_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_posts" ADD CONSTRAINT "match_posts_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_posts" ADD CONSTRAINT "match_posts_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_requests" ADD CONSTRAINT "match_requests_match_post_id_fkey" FOREIGN KEY ("match_post_id") REFERENCES "match_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_requests" ADD CONSTRAINT "match_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_requests" ADD CONSTRAINT "match_requests_responded_by_fkey" FOREIGN KEY ("responded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "no_show_records" ADD CONSTRAINT "no_show_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "no_show_records" ADD CONSTRAINT "no_show_records_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "no_show_records" ADD CONSTRAINT "no_show_records_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "no_show_records" ADD CONSTRAINT "no_show_records_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- CUSTOM POSTGRESQL CHECK CONSTRAINTS (docs/02-architecture-and-erd.md)
-- ============================================================================

ALTER TABLE "users"
    ADD CONSTRAINT "chk_users_no_show_non_negative" CHECK ("no_show_count" >= 0),
    ADD CONSTRAINT "chk_users_player_skill_not_any" CHECK ("skill_level" IS NULL OR "skill_level" <> 'ANY');

ALTER TABLE "venues"
    ADD CONSTRAINT "chk_venues_reject_reason" CHECK (
        "status" <> 'REJECTED' OR ("rejection_reason" IS NOT NULL AND LENGTH(TRIM("rejection_reason")) >= 5)
    );

ALTER TABLE "operating_hours"
    ADD CONSTRAINT "chk_operating_hours_dow" CHECK ("day_of_week" BETWEEN 1 AND 7),
    ADD CONSTRAINT "chk_operating_hours_time_range" CHECK ("is_closed" = TRUE OR "open_time" < "close_time"),
    ADD CONSTRAINT "chk_operating_hours_30m_grid" CHECK (
        EXTRACT(MINUTE FROM "open_time")  IN (0, 30) AND EXTRACT(SECOND FROM "open_time")  = 0 AND
        EXTRACT(MINUTE FROM "close_time") IN (0, 30) AND EXTRACT(SECOND FROM "close_time") = 0
    );

ALTER TABLE "price_rules"
    ADD CONSTRAINT "chk_price_rules_time_range" CHECK ("start_time" < "end_time"),
    ADD CONSTRAINT "chk_price_rules_30m_grid" CHECK (
        EXTRACT(MINUTE FROM "start_time") IN (0, 30) AND EXTRACT(SECOND FROM "start_time") = 0 AND
        EXTRACT(MINUTE FROM "end_time")   IN (0, 30) AND EXTRACT(SECOND FROM "end_time")   = 0
    ),
    ADD CONSTRAINT "chk_price_rules_hourly_price" CHECK ("hourly_price" > 0 AND "hourly_price" % 1000 = 0);

ALTER TABLE "bookings"
    ADD CONSTRAINT "chk_bookings_slot_count" CHECK ("slot_count" BETWEEN 2 AND 8),
    ADD CONSTRAINT "chk_bookings_time_order" CHECK ("start_time" < "end_time" AND "play_start_at" < "play_end_at"),
    ADD CONSTRAINT "chk_bookings_amounts" CHECK ("total_price" >= 0 AND "deposit_amount" >= 0 AND "paid_amount" >= 0),
    ADD CONSTRAINT "chk_bookings_reject_reason" CHECK (
        "status" <> 'REJECTED' OR ("rejected_reason" IS NOT NULL AND LENGTH(TRIM("rejected_reason")) >= 5)
    ),
    ADD CONSTRAINT "chk_bookings_owner_cancel_reason" CHECK (
        "cancelled_by_role" IS DISTINCT FROM 'OWNER'
        OR ("cancel_reason" IS NOT NULL AND LENGTH(TRIM("cancel_reason")) >= 5)
    );

ALTER TABLE "booking_slots"
    ADD CONSTRAINT "chk_booking_slots_price" CHECK ("slot_price" >= 0),
    ADD CONSTRAINT "chk_booking_slots_30m_duration" CHECK (
        "slot_start_time" < "slot_end_time"
        AND "slot_end_time" = "slot_start_time" + INTERVAL '30 minutes'
        AND EXTRACT(MINUTE FROM "slot_start_time") IN (0, 30)
        AND EXTRACT(SECOND FROM "slot_start_time") = 0
    );

ALTER TABLE "match_posts"
    ADD CONSTRAINT "chk_match_posts_needed" CHECK ("needed_players" BETWEEN 1 AND 10),
    ADD CONSTRAINT "chk_match_posts_capacity" CHECK ("current_joined" >= 0 AND "current_joined" <= "needed_players"),
    ADD CONSTRAINT "chk_match_posts_cost" CHECK ("cost_per_player" IS NULL OR "cost_per_player" >= 0);

ALTER TABLE "match_requests"
    ADD CONSTRAINT "chk_match_requests_skill_not_any" CHECK ("requester_skill_level" <> 'ANY'),
    ADD CONSTRAINT "chk_match_requests_withdraw_limit" CHECK ("withdraw_count" BETWEEN 0 AND 1);

-- ============================================================================
-- PARTIAL UNIQUE INDEXES (CHỐNG ĐẶT TRÙNG & BẤT BIẾN NGHIỆP VỤ CỨNG)
-- ============================================================================

-- [1] Chống đặt trùng tuyệt đối theo từng slot 30 phút (BR-07, NFR-01)
CREATE UNIQUE INDEX "uq_booking_slots_active_slot"
    ON "booking_slots" ("court_id", "play_date", "slot_start_time")
    WHERE "is_active" = TRUE;

-- [2] Mỗi người chơi chỉ duy trì tối đa 1 đơn HOLD đang hoạt động (BR-08)
CREATE UNIQUE INDEX "uq_bookings_one_active_hold_per_player"
    ON "bookings" ("player_id")
    WHERE "status" = 'HOLD';

-- [3] Mỗi đơn đặt sân chỉ có tối đa 1 kèo đang mở (OPEN hoặc FULL) (BR-14)
CREATE UNIQUE INDEX "uq_match_posts_one_active_per_booking"
    ON "match_posts" ("booking_id")
    WHERE "status" IN ('OPEN', 'FULL');

-- ============================================================================
-- PARTIAL & GIN COMPOSITE INDEXES TỐI ƯU TRUY VẤN (NFR-11, WORKER 15s)
-- ============================================================================

CREATE INDEX "idx_booking_slots_venue_date_active"
    ON "booking_slots" ("venue_id", "play_date", "court_id", "slot_start_time")
    WHERE "is_active" = TRUE;

CREATE INDEX "idx_bookings_hold_expiry"
    ON "bookings" ("hold_expires_at")
    WHERE "status" = 'HOLD';

CREATE INDEX "idx_bookings_confirm_expiry"
    ON "bookings" ("confirm_expires_at")
    WHERE "status" = 'PENDING_CONFIRMATION';

CREATE INDEX "idx_venues_active_district_city"
    ON "venues" ("city", "district")
    WHERE "status" = 'ACTIVE';

CREATE INDEX "idx_venues_amenities_gin"
    ON "venues" USING GIN ("amenities");

CREATE INDEX "idx_match_posts_open_discovery"
    ON "match_posts" ("play_date", "skill_level", "venue_id")
    WHERE "status" = 'OPEN';

CREATE INDEX "idx_match_posts_auto_close"
    ON "match_posts" ("play_start_at")
    WHERE "status" IN ('OPEN', 'FULL');

CREATE INDEX "idx_refresh_tokens_user_active"
    ON "refresh_tokens" ("user_id", "expires_at")
    WHERE "revoked_at" IS NULL;

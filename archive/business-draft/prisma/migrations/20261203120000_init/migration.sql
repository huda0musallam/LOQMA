-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ORG_MEMBER', 'ADMIN');

-- CreateEnum
CREATE TYPE "OrganizationType" AS ENUM ('RESTAURANT', 'BAKERY', 'CHARITY');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "Governorate" AS ENUM ('DAMASCUS', 'RIF_DIMASHQ', 'ALEPPO', 'HOMS', 'HAMA', 'LATAKIA', 'TARTUS', 'IDLIB', 'DARAA', 'AS_SUWAYDA', 'QUNEITRA', 'DEIR_EZ_ZOR', 'AL_HASAKAH', 'AR_RAQQA');

-- CreateEnum
CREATE TYPE "FoodCategory" AS ENUM ('PREPARED_MEALS', 'BREAD', 'PASTRIES', 'DESSERTS', 'OTHER');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'AVAILABLE', 'RESERVED', 'COMPLETED', 'EXPIRED', 'CANCELLED', 'REMOVED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('RESERVED', 'PICKED_UP', 'COMPLETED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('FOOD_CONDITION', 'INACCURATE_INFORMATION', 'NO_SHOW', 'MISCONDUCT', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('ORGANIZATION_SUBMITTED', 'ORGANIZATION_APPROVED', 'ORGANIZATION_REJECTED', 'ORGANIZATION_SUSPENDED', 'ORGANIZATION_REINSTATED', 'LISTING_PUBLISHED', 'LISTING_CANCELLED', 'LISTING_REMOVED', 'RESERVATION_CREATED', 'RESERVATION_CANCELLED', 'RESERVATION_PICKED_UP', 'RESERVATION_COMPLETED', 'RESERVATION_EXPIRED', 'REPORT_CREATED', 'REPORT_RESOLVED', 'REPORT_DISMISSED');

-- CreateEnum
CREATE TYPE "AuditEntity" AS ENUM ('ORGANIZATION', 'LISTING', 'RESERVATION', 'REPORT');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ORG_MEMBER',
    "organization_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "type" "OrganizationType" NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(1000),
    "phone" VARCHAR(20) NOT NULL,
    "governorate" "Governorate" NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "area" VARCHAR(100) NOT NULL,
    "street_or_landmark" VARCHAR(200) NOT NULL,
    "building_details" VARCHAR(200),
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verification_note" VARCHAR(1000),
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food_listings" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "category" "FoodCategory" NOT NULL,
    "description" VARCHAR(1000),
    "total_quantity" INTEGER NOT NULL,
    "available_quantity" INTEGER NOT NULL,
    "serves_people" INTEGER NOT NULL,
    "pickup_deadline" TIMESTAMP(3) NOT NULL,
    "pickup_instructions" VARCHAR(500),
    "ingredients" VARCHAR(1000) NOT NULL,
    "allergens" VARCHAR(500) NOT NULL,
    "prepared_at" TIMESTAMP(3),
    "storage_info" VARCHAR(500),
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "status_note" VARCHAR(1000),
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "food_listings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "food_images" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "mime_type" VARCHAR(20) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "food_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_reservations" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "charity_organization_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "reserved_quantity" INTEGER NOT NULL,
    "received_quantity" INTEGER,
    "receipt_notes" VARCHAR(1000),
    "status" "ReservationStatus" NOT NULL DEFAULT 'RESERVED',
    "cancel_reason" VARCHAR(500),
    "picked_up_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pickup_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reported_organization_id" UUID NOT NULL,
    "listing_id" UUID,
    "reservation_id" UUID,
    "reason" "ReportReason" NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolution_note" VARCHAR(1000),
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "action" "AuditAction" NOT NULL,
    "entity_type" "AuditEntity" NOT NULL,
    "entity_id" UUID NOT NULL,
    "note" VARCHAR(1000),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_organization_id_idx" ON "users"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "organizations_verification_status_submitted_at_idx" ON "organizations"("verification_status", "submitted_at");

-- CreateIndex
CREATE INDEX "organizations_governorate_city_idx" ON "organizations"("governorate", "city");

-- CreateIndex
CREATE INDEX "food_listings_status_pickup_deadline_idx" ON "food_listings"("status", "pickup_deadline");

-- CreateIndex
CREATE INDEX "food_listings_organization_id_created_at_idx" ON "food_listings"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "food_images_listing_id_key" ON "food_images"("listing_id");

-- CreateIndex
CREATE INDEX "pickup_reservations_listing_id_status_idx" ON "pickup_reservations"("listing_id", "status");

-- CreateIndex
CREATE INDEX "pickup_reservations_charity_organization_id_created_at_idx" ON "pickup_reservations"("charity_organization_id", "created_at");

-- CreateIndex
CREATE INDEX "pickup_reservations_status_created_at_idx" ON "pickup_reservations"("status", "created_at");

-- CreateIndex
CREATE INDEX "reports_status_created_at_idx" ON "reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "reports_reporter_id_created_at_idx" ON "reports"("reporter_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_created_at_idx" ON "audit_logs"("entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "food_images" ADD CONSTRAINT "food_images_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "food_listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "food_listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_charity_organization_id_fkey" FOREIGN KEY ("charity_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reported_organization_id_fkey" FOREIGN KEY ("reported_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "food_listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "pickup_reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Quantity invariants (added by hand: Prisma cannot model CHECK constraints).
-- These are the last line of defence against over-reservation; the API also enforces them.
ALTER TABLE "food_listings"
  ADD CONSTRAINT "food_listings_total_quantity_positive" CHECK ("total_quantity" > 0),
  ADD CONSTRAINT "food_listings_available_quantity_range" CHECK ("available_quantity" >= 0 AND "available_quantity" <= "total_quantity"),
  ADD CONSTRAINT "food_listings_serves_people_positive" CHECK ("serves_people" > 0);

ALTER TABLE "pickup_reservations"
  ADD CONSTRAINT "pickup_reservations_reserved_quantity_positive" CHECK ("reserved_quantity" > 0),
  ADD CONSTRAINT "pickup_reservations_received_quantity_range" CHECK ("received_quantity" IS NULL OR ("received_quantity" >= 0 AND "received_quantity" <= "reserved_quantity"));

ALTER TABLE "food_images"
  ADD CONSTRAINT "food_images_size_range" CHECK ("size_bytes" > 0 AND "size_bytes" <= 2097152);

-- Organization members must belong to an organization; admins must not.
ALTER TABLE "users"
  ADD CONSTRAINT "users_role_organization" CHECK (("role" = 'ADMIN' AND "organization_id" IS NULL) OR ("role" = 'ORG_MEMBER' AND "organization_id" IS NOT NULL));

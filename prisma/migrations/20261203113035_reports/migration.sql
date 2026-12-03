-- CreateEnum
CREATE TYPE "report_reason" AS ENUM ('UNSAFE_FOOD', 'INACCURATE_INFORMATION', 'NO_SHOW', 'MISCONDUCT', 'OTHER');

-- CreateEnum
CREATE TYPE "report_status" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "reporter_organization_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "reported_organization_id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "reservation_id" UUID,
    "reason" "report_reason" NOT NULL,
    "description" VARCHAR(1000) NOT NULL,
    "status" "report_status" NOT NULL DEFAULT 'OPEN',
    "resolution_note" VARCHAR(500),
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reports_status_created_at_idx" ON "reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "reports_reporter_organization_id_created_at_idx" ON "reports"("reporter_organization_id", "created_at");

-- CreateIndex
CREATE INDEX "reports_reported_organization_id_created_at_idx" ON "reports"("reported_organization_id", "created_at");

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_organization_id_fkey" FOREIGN KEY ("reporter_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reported_organization_id_fkey" FOREIGN KEY ("reported_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "food_listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "pickup_reservations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (Prisma has no CHECK support): an organization never reports itself, and the
-- admin's decision (who, when, note) is recorded exactly when the report leaves OPEN.
ALTER TABLE "reports" ADD CONSTRAINT "reports_not_self_check" CHECK ("reporter_organization_id" <> "reported_organization_id");
ALTER TABLE "reports" ADD CONSTRAINT "reports_decision_check" CHECK (
  ("status" = 'OPEN' AND "resolved_at" IS NULL AND "resolved_by_id" IS NULL AND "resolution_note" IS NULL)
  OR ("status" <> 'OPEN' AND "resolved_at" IS NOT NULL AND "resolved_by_id" IS NOT NULL AND "resolution_note" IS NOT NULL)
);

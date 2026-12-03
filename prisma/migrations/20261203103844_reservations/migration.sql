-- CreateEnum
CREATE TYPE "reservation_status" AS ENUM ('RESERVED', 'PICKED_UP', 'COMPLETED', 'CANCELLED', 'EXPIRED');

-- CreateTable
CREATE TABLE "pickup_reservations" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "status" "reservation_status" NOT NULL DEFAULT 'RESERVED',
    "quantity" INTEGER NOT NULL,
    "received_quantity" INTEGER,
    "notes" VARCHAR(500),
    "created_by_id" UUID NOT NULL,
    "picked_up_at" TIMESTAMP(3),
    "picked_up_by_id" UUID,
    "completed_at" TIMESTAMP(3),
    "completed_by_id" UUID,
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by_id" UUID,
    "expired_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pickup_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pickup_reservations_listing_id_status_idx" ON "pickup_reservations"("listing_id", "status");

-- CreateIndex
CREATE INDEX "pickup_reservations_organization_id_created_at_idx" ON "pickup_reservations"("organization_id", "created_at");

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "food_listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_picked_up_by_id_fkey" FOREIGN KEY ("picked_up_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_completed_by_id_fkey" FOREIGN KEY ("completed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (Prisma has no CHECK support): a reservation always holds a positive quantity,
-- the received quantity is recorded exactly when the reservation is COMPLETED, and it never
-- exceeds what was reserved.
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_quantity_check" CHECK ("quantity" > 0);
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_received_quantity_check" CHECK ("received_quantity" IS NULL OR ("received_quantity" >= 0 AND "received_quantity" <= "quantity"));
ALTER TABLE "pickup_reservations" ADD CONSTRAINT "pickup_reservations_completed_check" CHECK (("status" = 'COMPLETED') = ("received_quantity" IS NOT NULL));

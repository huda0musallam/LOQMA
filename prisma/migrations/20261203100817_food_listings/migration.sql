-- CreateEnum
CREATE TYPE "food_category" AS ENUM ('PREPARED_MEALS', 'BREAD', 'PASTRIES', 'DESSERTS', 'OTHER');

-- CreateEnum
CREATE TYPE "quantity_unit" AS ENUM ('MEAL', 'PIECE', 'KILOGRAM', 'BUNDLE', 'BOX');

-- CreateEnum
CREATE TYPE "listing_status" AS ENUM ('AVAILABLE', 'RESERVED', 'COMPLETED', 'EXPIRED', 'CANCELLED');

-- CreateTable
CREATE TABLE "food_listings" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(1000),
    "category" "food_category" NOT NULL,
    "status" "listing_status" NOT NULL DEFAULT 'AVAILABLE',
    "total_quantity" INTEGER NOT NULL,
    "available_quantity" INTEGER NOT NULL,
    "quantity_unit" "quantity_unit" NOT NULL,
    "servings" INTEGER NOT NULL,
    "ingredients" VARCHAR(1000) NOT NULL,
    "allergens" VARCHAR(500),
    "prepared_at" TIMESTAMP(3),
    "storage_conditions" VARCHAR(500),
    "pickup_start_at" TIMESTAMP(3),
    "pickup_deadline" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "food_listings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "food_listings_status_pickup_deadline_idx" ON "food_listings"("status", "pickup_deadline");

-- CreateIndex
CREATE INDEX "food_listings_organization_id_created_at_idx" ON "food_listings"("organization_id", "created_at");

-- AddForeignKey
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (Prisma has no CHECK support): quantities stay consistent even if a bug or a
-- race gets past the application rules, and the pickup window is never inverted.
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_total_quantity_check" CHECK ("total_quantity" > 0);
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_available_quantity_check" CHECK ("available_quantity" >= 0 AND "available_quantity" <= "total_quantity");
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_servings_check" CHECK ("servings" > 0);
ALTER TABLE "food_listings" ADD CONSTRAINT "food_listings_pickup_window_check" CHECK ("pickup_start_at" IS NULL OR "pickup_start_at" < "pickup_deadline");

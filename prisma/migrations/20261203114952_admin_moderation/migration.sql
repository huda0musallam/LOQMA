-- AlterEnum
ALTER TYPE "admin_action_type" ADD VALUE 'DONATION_REMOVED';

-- AlterTable
ALTER TABLE "admin_actions" ADD COLUMN     "listing_id" UUID;

-- CreateIndex
CREATE INDEX "admin_actions_listing_id_idx" ON "admin_actions"("listing_id");

-- AddForeignKey
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "food_listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (Prisma has no CHECK support): a removal always names its listing and its
-- reason, and no other action has a listing. The type is compared as text because a value
-- added to an enum cannot be used as that enum in the transaction that adds it.
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_listing_check" CHECK (("type"::text = 'DONATION_REMOVED') = ("listing_id" IS NOT NULL));
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_removal_reason_check" CHECK ("type"::text <> 'DONATION_REMOVED' OR "reason" IS NOT NULL);

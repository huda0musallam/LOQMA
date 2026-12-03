-- AlterEnum
ALTER TYPE "organization_type" ADD VALUE 'DONOR';

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "profile_completed_at" TIMESTAMP(3),
ALTER COLUMN "phone" DROP NOT NULL,
ALTER COLUMN "governorate" DROP NOT NULL,
ALTER COLUMN "district" DROP NOT NULL,
ALTER COLUMN "address" DROP NOT NULL;

-- Hand-written from here (Prisma has no CHECK support).

-- Organizations registered before this migration gave every detail at registration.
UPDATE "organizations" SET "profile_completed_at" = "created_at";

-- A completed profile has an establishment type and every required contact detail.
-- "type" is compared as text: PostgreSQL does not allow the enum value added above to be used
-- as an enum in the transaction that adds it.
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_profile_completed_check" CHECK (
  "profile_completed_at" IS NULL
  OR (
    "type"::text <> 'DONOR'
    AND "phone" IS NOT NULL
    AND "governorate" IS NOT NULL
    AND "district" IS NOT NULL
    AND "address" IS NOT NULL
  )
);

-- An organization is never approved before its profile is completed.
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_approved_completed_check" CHECK (
  "status" <> 'APPROVED' OR "profile_completed_at" IS NOT NULL
);

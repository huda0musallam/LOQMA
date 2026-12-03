-- CreateTable
CREATE TABLE "food_images" (
    "id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "mime_type" VARCHAR(20) NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "food_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "food_images_listing_id_key" ON "food_images"("listing_id");

-- AddForeignKey
ALTER TABLE "food_images" ADD CONSTRAINT "food_images_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "food_listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written (Prisma has no CHECK support): the upload rules hold in the database too.
-- 2097152 bytes = 2 MB.
ALTER TABLE "food_images" ADD CONSTRAINT "food_images_mime_type_check" CHECK ("mime_type" IN ('image/jpeg', 'image/png', 'image/webp'));
ALTER TABLE "food_images" ADD CONSTRAINT "food_images_byte_size_check" CHECK ("byte_size" BETWEEN 1 AND 2097152 AND "byte_size" = octet_length("data"));

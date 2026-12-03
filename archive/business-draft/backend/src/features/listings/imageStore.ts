import { getPrisma, type Tx } from '../../db/prisma.js';
import type { ImageMimeType } from '../../lib/imageType.js';

export interface StoredImage {
  mimeType: string;
  data: Uint8Array;
  updatedAt: Date;
}

/**
 * Where listing photos live. The MVP keeps the bytes in PostgreSQL (food_images); moving to
 * object storage later means writing another implementation of this interface, not changing
 * listing business logic.
 */
export interface ImageStore {
  save(tx: Tx, listingId: string, image: { mimeType: ImageMimeType; data: Buffer }): Promise<void>;
  load(listingId: string): Promise<StoredImage | null>;
}

export const postgresImageStore: ImageStore = {
  async save(tx, listingId, { mimeType, data }) {
    const bytes = new Uint8Array(data);
    await tx.foodImage.upsert({
      where: { listingId },
      create: { listingId, mimeType, sizeBytes: bytes.byteLength, data: bytes },
      update: { mimeType, sizeBytes: bytes.byteLength, data: bytes },
      select: { id: true },
    });
  },

  load(listingId) {
    return getPrisma().foodImage.findUnique({
      where: { listingId },
      select: { mimeType: true, data: true, updatedAt: true },
    });
  },
};

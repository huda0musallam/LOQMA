import { getPrisma, type Tx } from '../../db/prisma.js';
import type { ImageMimeType } from '../../lib/imageType.js';

/**
 * Where listing photos are kept. The service only knows this interface, so moving the bytes to
 * object storage later means writing another implementation, not changing listing rules.
 */
export interface ImageStore {
  /** Stores the listing's photo, replacing the previous one. */
  save(tx: Tx, listingId: string, image: { mimeType: ImageMimeType; data: Buffer }): Promise<void>;
  load(listingId: string): Promise<{ mimeType: string; data: Uint8Array } | null>;
  /** Returns false when the listing had no photo. */
  remove(tx: Tx, listingId: string): Promise<boolean>;
}

/** MVP implementation: the bytes live in PostgreSQL (food_images), one row per listing. */
export const imageStore: ImageStore = {
  save: async (tx, listingId, { mimeType, data }) => {
    const bytes = new Uint8Array(data);
    const image = { mimeType, byteSize: bytes.byteLength, data: bytes };
    await tx.foodImage.upsert({
      where: { listingId },
      create: { listingId, ...image },
      update: image,
      select: { id: true },
    });
  },

  load: (listingId) =>
    getPrisma().foodImage.findUnique({
      where: { listingId },
      select: { mimeType: true, data: true },
    }),

  remove: async (tx, listingId) => {
    const { count } = await tx.foodImage.deleteMany({ where: { listingId } });
    return count > 0;
  },
};

// Add local test photos to matching demo donations in a local development database.
// This is deliberately separate from seedDemo.ts: it never recreates donation records and
// inserts only missing FoodImage rows.
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../db/prisma.js';

const demoPhotos = [
  {
    organizationId: '5eed0001-0000-4000-8000-000000000001',
    title: 'وجبات أرز بالدجاج',
    category: 'PREPARED_MEALS',
    file: 'chicken-rice.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000001',
    title: 'شوربة عدس',
    category: 'PREPARED_MEALS',
    file: 'lentil-soup.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000002',
    title: 'خبز عربي طازج',
    category: 'BREAD',
    file: 'flatbread.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000002',
    title: 'معجنات بالجبنة والزعتر',
    category: 'PASTRIES',
    file: 'cheese-zaatar-pastries.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000003',
    title: 'كبة مشوية مع لبن',
    category: 'PREPARED_MEALS',
    file: 'kibbeh.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000003',
    title: 'فواكه مشكلة',
    category: 'OTHER',
    file: 'mixed-fruit.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000004',
    title: 'بقلاوة مشكلة',
    category: 'DESSERTS',
    file: 'baklava.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000001',
    title: 'فريكة باللحم',
    category: 'PREPARED_MEALS',
    file: 'freekeh-lamb.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000002',
    title: 'خبز صاج',
    category: 'BREAD',
    file: 'flatbread.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000003',
    title: 'أرز بالخضار',
    category: 'PREPARED_MEALS',
    file: 'vegetable-rice.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000004',
    title: 'كعك بالسمسم',
    category: 'PASTRIES',
    file: 'sesame-cookies.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000001',
    title: 'سلطة معكرونة',
    category: 'PREPARED_MEALS',
    file: 'pasta-salad.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000001',
    title: 'برغل بالبندورة',
    category: 'PREPARED_MEALS',
    file: 'bulgur-tomato.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000002',
    title: 'خبز عربي',
    category: 'BREAD',
    file: 'flatbread.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000001',
    title: 'مجدرة مع سلطة',
    category: 'PREPARED_MEALS',
    file: 'mujaddara.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000004',
    title: 'هريسة بالقشطة',
    category: 'DESSERTS',
    file: 'harisa-cream.jpg',
  },
  {
    organizationId: '5eed0001-0000-4000-8000-000000000007',
    title: 'خبز تنور',
    category: 'BREAD',
    file: 'flatbread.jpg',
  },
] as const;

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const photosDirectory = fileURLToPath(new URL('./demo-photos/', import.meta.url));

async function main(): Promise<void> {
  const env = loadEnv();
  const host = new URL(env.DATABASE_URL).hostname;
  if (env.NODE_ENV !== 'development' || !['localhost', '127.0.0.1', '::1'].includes(host)) {
    console.error('Refusing to attach demo photos: use a local development database only.');
    process.exitCode = 1;
    return;
  }

  const prisma = connectDatabase(env.DATABASE_URL);
  try {
    const matches = await prisma.foodListing.findMany({
      where: {
        OR: demoPhotos.map(({ organizationId, title, category }) => ({
          organizationId,
          title,
          category,
        })),
      },
      select: {
        id: true,
        organizationId: true,
        title: true,
        category: true,
        image: { select: { id: true } },
      },
    });
    const missingImages = matches.filter(({ image }) => image === null);
    const rows = await Promise.all(
      missingImages.map(async (listing) => {
        const fixture = demoPhotos.find(
          (photo) =>
            photo.organizationId === listing.organizationId &&
            photo.title === listing.title &&
            photo.category === listing.category,
        );
        if (!fixture) return null;
        const data = await readFile(join(photosDirectory, fixture.file));
        if (
          data.byteLength > MAX_IMAGE_BYTES ||
          data[0] !== 0xff ||
          data[1] !== 0xd8 ||
          data[2] !== 0xff
        ) {
          throw new Error(`Invalid or oversized local JPEG: ${fixture.file}`);
        }
        return {
          id: randomUUID(),
          listingId: listing.id,
          mimeType: 'image/jpeg',
          byteSize: data.byteLength,
          data,
        };
      }),
    );
    const insertRows = rows.filter((row): row is NonNullable<typeof row> => row !== null);
    const result = await prisma.foodImage.createMany({ data: insertRows, skipDuplicates: true });
    console.log(`Added ${result.count} demo photos; existing photos were left unchanged.`);
    console.log(
      `${demoPhotos.length - matches.length} demo listings were not found and were left unchanged.`,
    );
  } finally {
    await disconnectDatabase();
  }
}

await main();

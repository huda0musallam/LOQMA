import { describe, expect, it } from 'vitest';
import { detectImageType, MAX_IMAGE_BYTES } from './imageType.js';

const bytes = (...parts: (string | number[])[]) =>
  Buffer.concat(
    parts.map((part) =>
      typeof part === 'string' ? Buffer.from(part, 'latin1') : Buffer.from(part),
    ),
  );

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const padding = new Array<number>(32).fill(0);

describe('detectImageType', () => {
  it('recognizes a JPEG by its first bytes', () => {
    expect(detectImageType(bytes([0xff, 0xd8, 0xff, 0xe0], padding))).toBe('image/jpeg');
  });

  it('recognizes a PNG by its signature and header chunk', () => {
    expect(detectImageType(bytes(PNG_SIGNATURE, [0, 0, 0, 13], 'IHDR', padding))).toBe('image/png');
  });

  it.each(['VP8 ', 'VP8L', 'VP8X'])('recognizes a WebP whose first chunk is %s', (chunk) => {
    expect(detectImageType(bytes('RIFF', [0x40, 0, 0, 0], 'WEBP', chunk, padding))).toBe(
      'image/webp',
    );
  });

  it.each([
    ['an empty file', bytes()],
    ['only a JPEG marker', bytes([0xff, 0xd8, 0xff])],
    ['a GIF', bytes('GIF89a', padding)],
    ['a PDF', bytes('%PDF-1.7', padding)],
    ['an SVG', bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['HTML', bytes('<!DOCTYPE html><html><body></body></html>')],
    ['a PNG signature without a header chunk', bytes(PNG_SIGNATURE, padding)],
    ['a RIFF file that is audio', bytes('RIFF', [0x40, 0, 0, 0], 'WAVE', 'fmt ', padding)],
    ['a WebP container without an image chunk', bytes('RIFF', [0x40, 0, 0, 0], 'WEBP', padding)],
  ])('returns null for %s', (_case, file) => {
    expect(detectImageType(file)).toBeNull();
  });
});

describe('MAX_IMAGE_BYTES', () => {
  it('is 2 MB', () => {
    expect(MAX_IMAGE_BYTES).toBe(2_097_152);
  });
});

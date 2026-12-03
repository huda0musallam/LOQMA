export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageMimeType = (typeof ALLOWED_IMAGE_TYPES)[number];

/** 2 MB. The CHECK constraint on food_images.byte_size uses the same number. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function hasBytes(file: Uint8Array, expected: readonly number[], offset = 0): boolean {
  return (
    file.length >= offset + expected.length &&
    expected.every((byte, index) => file[offset + index] === byte)
  );
}

function hasText(file: Uint8Array, expected: string, offset: number): boolean {
  return hasBytes(
    file,
    Array.from(expected, (character) => character.charCodeAt(0)),
    offset,
  );
}

/**
 * The image type according to the file's own content: its signature and the start of its first
 * chunk. The file name and the Content-Type sent by the client are never trusted. Returns null
 * for anything that is not a JPEG, PNG or WebP image.
 *
 * This identifies the format; it does not decode the picture. Images are only ever served back
 * with this type and `X-Content-Type-Options: nosniff`, so a browser never runs them as code.
 */
export function detectImageType(file: Uint8Array): ImageMimeType | null {
  // JPEG: start-of-image marker followed by the first segment marker.
  if (file.length > 3 && hasBytes(file, [0xff, 0xd8, 0xff])) return 'image/jpeg';

  // PNG: fixed 8-byte signature, then the mandatory IHDR chunk.
  if (
    hasBytes(file, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) &&
    hasText(file, 'IHDR', 12)
  ) {
    return 'image/png';
  }

  // WebP: a RIFF container of type WEBP whose first chunk is VP8, VP8L or VP8X.
  if (hasText(file, 'RIFF', 0) && hasText(file, 'WEBP', 8) && hasText(file, 'VP8', 12)) {
    return 'image/webp';
  }

  return null;
}

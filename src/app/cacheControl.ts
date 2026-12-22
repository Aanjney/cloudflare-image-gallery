export const PRIVATE_NO_STORE = 'private, no-store';

/** Bounds how long other data centers serve a deleted photo. R2 keeps resized images, so a miss is cheap. */
export const IMAGE_EDGE_TTL_SECONDS = 3600;

// Image URLs never change bytes, so browsers can keep them.
export const PUBLIC_IMAGE_CACHE = `public, max-age=31536000, s-maxage=${IMAGE_EDGE_TTL_SECONDS}, immutable`;

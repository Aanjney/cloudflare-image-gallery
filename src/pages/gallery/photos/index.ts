// Wrangler bundles *.bin as binary modules by default, like the fonts.
import colorplus from './kodak-colorplus-v1.webp.bin';
import agentShadow from './agent-shadow-v1.webp.bin';
import camera from './camera-in-hands-v1.webp.bin';
import gold from './kodak-gold-v1.webp.bin';
import goldLarge from './kodak-gold-large-v1.webp.bin';
import ultramax from './kodak-ultramax-v1.webp.bin';
import unlabelled from './unlabelled-v1.webp.bin';

export const PHOTO_PATH = '/objects/';

/** Photos of the real film rolls and camera. Served as immutable, so a changed photo needs a new file name. */
export const PHOTOS = {
  'kodak-colorplus-v1.webp': colorplus,
  'kodak-ultramax-v1.webp': ultramax,
  'kodak-gold-v1.webp': gold,
  'kodak-gold-large-v1.webp': goldLarge,
  'unlabelled-v1.webp': unlabelled,
  'agent-shadow-v1.webp': agentShadow,
  'camera-in-hands-v1.webp': camera,
} as const;

export const photoUrl = (name: keyof typeof PHOTOS) => PHOTO_PATH + name;

/** The small roll photos are all 300px high. The width keeps their place while they load. */
export const ROLL_PHOTOS = {
  colorplus: { src: photoUrl('kodak-colorplus-v1.webp'), width: 167 },
  ultramax: { src: photoUrl('kodak-ultramax-v1.webp'), width: 168 },
  gold: { src: photoUrl('kodak-gold-v1.webp'), width: 175 },
  agentShadow: { src: photoUrl('agent-shadow-v1.webp'), width: 466 },
  /** Stands in for a stock without a photo of its own. */
  unlabelled: { src: photoUrl('unlabelled-v1.webp'), width: 174 },
};

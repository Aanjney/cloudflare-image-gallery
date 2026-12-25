// Wrangler bundles *.bin as binary modules by default, like the fonts.
import colorplus from './kodak-colorplus-v1.webp.bin';
import colorplusAvif from './kodak-colorplus-v1.avif.bin';
import ultramax from './kodak-ultramax-v1.webp.bin';
import ultramaxAvif from './kodak-ultramax-v1.avif.bin';
import gold from './kodak-gold-v1.webp.bin';
import goldAvif from './kodak-gold-v1.avif.bin';
import goldMedium from './kodak-gold-medium-v1.webp.bin';
import goldMediumAvif from './kodak-gold-medium-v1.avif.bin';
import goldLarge from './kodak-gold-large-v1.webp.bin';
import goldLargeAvif from './kodak-gold-large-v1.avif.bin';
import unlabelled from './unlabelled-v1.webp.bin';
import unlabelledAvif from './unlabelled-v1.avif.bin';
import agentShadow from './agent-shadow-v2.webp.bin';
import agentShadowAvif from './agent-shadow-v2.avif.bin';
import panchrome from './panchrome-250d-v1.webp.bin';
import panchromeAvif from './panchrome-250d-v1.avif.bin';
import camera from './camera-in-hands-v1.webp.bin';
import cameraAvif from './camera-in-hands-v1.avif.bin';

export const PHOTO_PATH = '/objects/';

/** Photos of the real film rolls and camera. Served as immutable, so a changed photo needs a new file name. */
export const PHOTOS = {
  'kodak-colorplus-v1.webp': colorplus,
  'kodak-ultramax-v1.webp': ultramax,
  'kodak-gold-v1.webp': gold,
  'kodak-gold-medium-v1.webp': goldMedium,
  'kodak-gold-large-v1.webp': goldLarge,
  'unlabelled-v1.webp': unlabelled,
  'agent-shadow-v2.webp': agentShadow,
  'panchrome-250d-v1.webp': panchrome,
  'camera-in-hands-v1.webp': camera,
} as const;

/** The same photos at about half the size, sent under the same names to browsers that accept AVIF. */
export const PHOTOS_AVIF: Record<keyof typeof PHOTOS, ArrayBuffer> = {
  'kodak-colorplus-v1.webp': colorplusAvif,
  'kodak-ultramax-v1.webp': ultramaxAvif,
  'kodak-gold-v1.webp': goldAvif,
  'kodak-gold-medium-v1.webp': goldMediumAvif,
  'kodak-gold-large-v1.webp': goldLargeAvif,
  'unlabelled-v1.webp': unlabelledAvif,
  'agent-shadow-v2.webp': agentShadowAvif,
  'panchrome-250d-v1.webp': panchromeAvif,
  'camera-in-hands-v1.webp': cameraAvif,
};

export const photoUrl = (name: keyof typeof PHOTOS) => PHOTO_PATH + name;

/** The small roll photos are all 300px high. The width keeps their place while they load. */
export const ROLL_PHOTOS = {
  colorplus: { src: photoUrl('kodak-colorplus-v1.webp'), width: 167 },
  ultramax: { src: photoUrl('kodak-ultramax-v1.webp'), width: 168 },
  gold: { src: photoUrl('kodak-gold-v1.webp'), width: 175 },
  agentShadow: { src: photoUrl('agent-shadow-v2.webp'), width: 175 },
  panchrome: { src: photoUrl('panchrome-250d-v1.webp'), width: 175 },
  /** Stands in for a stock without a photo of its own. */
  unlabelled: { src: photoUrl('unlabelled-v1.webp'), width: 174 },
};

/** The page behind the copyright line. The licences of the roll photos ask for it. */
export const CREDITS_PATH = '/credits';
export const CREDITS = `Photo credits

The film rolls on this site are cut out, cropped and resized from these photos on Wikimedia Commons.

Kodak ColorPlus 200, by El Grafo, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Kodak_ColorPlus_200_135_film_cartridge_and_box.jpg

Kodak Ultramax 400, by El Grafo, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Kodak_Ultramax_400_135_film_cartridge_and_box_(02).jpg

Kodak Gold 200, by DYVER, CC BY-SA 4.0
https://commons.wikimedia.org/wiki/File:Kodak_Gold_200.jpg
The Agent Shadow and Panchrome 250D rolls are this photo with another label. They are CC BY-SA 4.0 too.

Unlabelled roll, by Runner1616, CC BY-SA 3.0
https://commons.wikimedia.org/wiki/File:Leica_Contax_cartridges.jpg

Licences
https://creativecommons.org/licenses/by-sa/4.0/
https://creativecommons.org/licenses/by-sa/3.0/

All other photos are by Aanjney. All rights reserved.
`;

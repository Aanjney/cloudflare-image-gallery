// Wrangler bundles *.bin as binary modules by default, so the fonts need no wrangler.toml change.
import anekLatin from './anek-latin-v1.woff2.bin';
import shrikhandTitle from './shrikhand-title-v1.woff2.bin';
import shrikhand from './shrikhand-v1.woff2.bin';

export const FONT_PATH = '/fonts/';

/** Served as immutable, so a changed font needs a new file name. */
export const FONTS = {
  'shrikhand-v1.woff2': shrikhand,
  'anek-latin-v1.woff2': anekLatin,
} as const;

const url = (name: keyof typeof FONTS) => FONT_PATH + name;

export const FONT_PRELOADS = Object.keys(FONTS)
  .map(
    (name) =>
      `<link rel="preload" href="${FONT_PATH}${name}" as="font" type="font/woff2" crossorigin />`,
  )
  .join('\n');

/** The fallbacks are scaled to the web fonts' width, so the swap barely moves text. */
export const FONT_CSS = `@font-face{font-family:Shrikhand;src:url(${url('shrikhand-v1.woff2')}) format('woff2');font-display:swap}
@font-face{font-family:'Anek Latin';src:url(${url('anek-latin-v1.woff2')}) format('woff2');font-weight:600;font-display:swap}
@font-face{font-family:'Display Fallback';src:local('Arial Bold Italic'),local('Arial-BoldItalicMT'),local('Liberation Sans Bold Italic');size-adjust:114%}
@font-face{font-family:'Text Fallback';src:local('Arial'),local('ArialMT'),local('Liberation Sans');size-adjust:84%}`;

const base64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

/**
 * Only the letters of the page title, 2 KB, so the title paints once and in its own font. Change the
 * title and you must subset again:
 * pyftsubset shrikhand-v1.woff2 --text="..." --flavor=woff2 --layout-features=kern --no-hinting
 */
export const TITLE_FONT_CSS = `@font-face{font-family:'Shrikhand Title';src:url(data:font/woff2;base64,${base64(shrikhandTitle)}) format('woff2')}`;

import { CREDITS_PATH, photoUrl } from './photos';
import { HOUSE_TONE } from './stocks';

export const ID = {
  grid: 'gallery',
  strip: 'strip',
  cartridge: 'cartridge',
  dockRolls: 'dockRolls',
  dockCount: 'dockCount',
  sheetToggle: 'sheetToggle',
  shutter: 'shutter',
  loupe: 'loupe',
  carousel: 'carousel',
  carouselStage: 'carouselStage',
  carouselImg: 'carouselImg',
  carouselPlace: 'carouselPlace',
  carouselDetails: 'carouselDetails',
  carouselCounter: 'carouselCounter',
  table: 'table',
  shotsLeft: 'shotsLeft',
  printed: 'printed',
  mail: 'mail',
  mailToggle: 'mailToggle',
  copyEmail: 'copyEmail',
  copyLabel: 'copyLabel',
} as const;

export const CLS = {
  carouselPrev: 'carousel-prev',
  carouselNext: 'carousel-next',
  carouselClose: 'carousel-close',
} as const;

export const CONTACT_EMAIL = 'aanjneygupta43@gmail.com';

const line = (d: string) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export const ICON = {
  // One photo in front, with a neighbour sliding in on each side.
  carousel: `<svg class="icon" viewBox="0 0 40 24" aria-hidden="true"><path class="solid" d="M11 3h18v18H11z"/><path d="M6.5 6H1.5v12h5M33.5 6h5v12h-5"/></svg>`,
  mail: line('M3 5h18v14H3zM3.5 6l8.5 7 8.5-7'),
  copy: line('M8 8h12v12H8zM4 16V4h12'),
  close: line('M5 5l14 14M19 5L5 19'),
  prev: line('M20 12H4m7-7l-7 7 7 7'),
  next: line('M4 12h16m-7-7l7 7-7 7'),
  sheet: line('M3 4h18v16H3zM3 9.3h18M3 14.6h18M9 4v16M15 4v16'),
  // A bulb: lit in the light theme, out in the darkroom.
  bulb: line(
    'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
  ),
};

/** A Canon Prima Super 130, the camera behind the photos. The lens and flash light up over the photo. */
/**
 * How wide the strip shows a photo, over 1.4. The strip never stops moving, so softer images do.
 * It follows --frame in the .reel rules. Phones always get the smallest image.
 */
export const STRIP_SIZES =
  '(max-width: 640px) 80px, (max-aspect-ratio: 4/5) clamp(140px, 27vh, 364px), clamp(160px, min(22.5vw, 35.4vh), 354px)';

/** The canister is as wide as 58% of its height, which the .cartridge and .reel rules set. */
const CARTRIDGE_SIZES = '(max-width: 640px) 97px, (max-aspect-ratio: 4/5) 230px, 280px';
const CAMERA = `<img src="${photoUrl('camera-in-hands-v1.webp')}" width="1240" height="649" loading="lazy" alt="" /><span class="cam-lens"></span><span class="cam-flash"></span>`;

export function buildGalleryBody(): string {
  return `<a href="#${ID.grid}" class="skip-link">Skip to photos</a>

<header class="hero" data-tone="${HOUSE_TONE}">
  <h1>Stills <br class="tall">from <br class="wide">my <br class="tall">film camera</h1>
  <div class="reel">
    <div class="strip" id="${ID.strip}" aria-hidden="true"></div>
    <div class="developer" aria-hidden="true"></div>
    <button type="button" class="cartridge" id="${ID.cartridge}" disabled aria-label="Pause the film">
      <img srcset="${photoUrl('kodak-gold-medium-v1.webp')} 291w, ${photoUrl('kodak-gold-large-v1.webp')} 466w" sizes="${CARTRIDGE_SIZES}" src="${photoUrl('kodak-gold-large-v1.webp')}" width="466" height="800" alt="" />
      <svg class="film-toggle" viewBox="0 0 48 48" aria-hidden="true"><path class="film-pause" d="M17 15h5v18h-5zM26 15h5v18h-5z"/><path class="film-play" d="M19 14l15 10-15 10z"/></svg>
    </button>
  </div>
</header>

<main id="${ID.grid}" tabindex="-1" aria-busy="true"></main>

<div class="loupe" id="${ID.loupe}" aria-hidden="true"><img alt="" /></div>

<dialog class="carousel" id="${ID.carousel}" aria-label="Photo viewer" data-tone="${HOUSE_TONE}">
  <div class="stage" id="${ID.carouselStage}"><img id="${ID.carouselImg}" alt="" decoding="async" /></div>
  <div class="plate">
    <p class="plate-place" id="${ID.carouselPlace}"></p>
    <p class="plate-details" id="${ID.carouselDetails}"></p>
    <p class="plate-count" id="${ID.carouselCounter}"></p>
    <div class="plate-nav">
      <button class="${CLS.carouselPrev}" type="button" aria-label="Previous photo">${ICON.prev}</button>
      <button class="${CLS.carouselNext}" type="button" aria-label="Next photo">${ICON.next}</button>
    </div>
  </div>
  <button class="${CLS.carouselClose}" type="button" aria-label="Close viewer">${ICON.close}</button>
</dialog>

<footer class="end" data-tone="${HOUSE_TONE}">
  <div class="table" id="${ID.table}"></div>
  <button type="button" class="camera" id="${ID.shutter}" disabled aria-label="Take a picture">${CAMERA}</button>
  <div class="end-strip">
  <p class="hint" aria-hidden="true">Press the shutter. <span id="${ID.shotsLeft}">36</span> left</p>
  <p class="unseen" id="${ID.printed}" aria-live="polite"></p>
  <p class="end-legal"><span>A project by Aanjney</span> <a href="${CREDITS_PATH}" title="Photo credits">&copy; ${new Date().getFullYear()}<span class="unseen">, photo credits</span></a></p>
  </div>
</footer>

<div class="dock" role="group" aria-label="Gallery controls">
  <div class="dock-rolls" id="${ID.dockRolls}"></div>
  <button type="button" id="${ID.sheetToggle}" disabled aria-pressed="false" aria-label="Contact sheet" title="Contact sheet">${ICON.sheet}</button>
  <button type="button" id="${ID.mailToggle}" popovertarget="${ID.mail}" aria-label="Contact">${ICON.mail}</button>
  <button type="button" id="themeToggle" disabled aria-label="Toggle light/dark mode">${ICON.bulb}</button>
  <span class="dock-count" id="${ID.dockCount}" aria-hidden="true">S</span>
</div>
<div class="mail" id="${ID.mail}" popover aria-label="Contact">
  <a href="mailto:${CONTACT_EMAIL}">${ICON.mail}Write to me</a>
  <button type="button" id="${ID.copyEmail}" disabled>${ICON.copy}<span id="${ID.copyLabel}" aria-live="polite">Copy address</span></button>
</div>`;
}

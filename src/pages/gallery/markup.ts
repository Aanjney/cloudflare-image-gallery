import { HOUSE_TONE } from './stocks';

export const ID = {
  grid: 'gallery',
  strip: 'strip',
  tally: 'tally',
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

const ICON = {
  close: line('M5 5l14 14M19 5L5 19'),
  prev: line('M20 12H4m7-7l-7 7 7 7'),
  next: line('M4 12h16m-7-7l7 7-7 7'),
  sheet: line('M3 4h18v16H3zM3 9.3h18M3 14.6h18M9 4v16M15 4v16'),
  // A bulb: lit in the light theme, out in the darkroom.
  bulb: line(
    'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
  ),
};

/** A 35mm canister. Each use takes its colours from --can and --label. */
const CANISTER_SYMBOL = `<svg width="0" height="0" class="defs" aria-hidden="true"><symbol id="can" viewBox="0 0 100 150">
<rect x="37" y="0" width="26" height="16" rx="3" fill="#333"/><rect x="42" y="136" width="16" height="12" rx="2" fill="#333"/>
<rect x="84" y="22" width="13" height="108" rx="2" fill="#262626"/>
<rect x="12" y="20" width="74" height="112" style="fill:var(--can)"/><rect x="12" y="62" width="74" height="42" style="fill:var(--label)"/>
<rect x="20" y="20" width="9" height="112" fill="#fff" opacity=".28"/><rect x="70" y="20" width="16" height="112" opacity=".22"/>
<rect x="8" y="11" width="82" height="12" rx="4" fill="#3d3d3d"/><rect x="8" y="128" width="82" height="12" rx="4" fill="#3d3d3d"/>
</symbol></svg>`;

export function buildGalleryBody(): string {
  return `${CANISTER_SYMBOL}
<a href="#${ID.grid}" class="skip-link">Skip to photos</a>

<header class="hero" data-tone="${HOUSE_TONE}">
  <nav class="top" aria-label="Main">
    <span>A project by Aanjney</span>
    <span class="top-links">
      <a href="#contact">Contact</a>
      <a href="https://github.com/Aanjney/cloudflare-image-gallery" target="_blank" rel="noopener noreferrer">Source</a>
    </span>
  </nav>
  <h1>Stills <br class="tall">from <br class="wide">my <br class="tall">film camera</h1>
  <div class="hero-row">
    <p id="${ID.tally}" class="tally"></p>
    <button type="button" class="shutter" id="${ID.shutter}" disabled><i aria-hidden="true"></i>Show me one</button>
  </div>
  <div class="reel" aria-hidden="true">
    <div class="strip" id="${ID.strip}"></div>
    <div class="developer"></div>
    <svg class="can" viewBox="0 0 100 150"><use href="#can"/><text x="49" y="93">36</text></svg>
  </div>
</header>

<main id="${ID.grid}" tabindex="-1"></main>

<div class="dock" role="group" aria-label="Gallery controls">
  <div class="dock-rolls" id="${ID.dockRolls}"></div>
  <button type="button" id="${ID.sheetToggle}" disabled aria-pressed="false">${ICON.sheet}<span>Contact sheet</span></button>
  <button type="button" id="themeToggle" disabled aria-label="Toggle light/dark mode">${ICON.bulb}</button>
  <span class="dock-count" id="${ID.dockCount}" aria-hidden="true">S</span>
</div>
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

<footer class="end" id="contact" data-tone="${HOUSE_TONE}">
  <h2>End of the roll</h2>
  <p class="end-mail"><a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL.replace('@', '<wbr>@')}</a>
    <button type="button" id="${ID.copyEmail}" disabled><span id="${ID.copyLabel}" aria-live="polite">Copy email</span></button></p>
  <p class="end-legal">&copy; ${new Date().getFullYear()} Aanjney. All rights reserved.</p>
</footer>`;
}

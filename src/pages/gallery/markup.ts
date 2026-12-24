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
  flip: line('M7 7h13v12H7zM4 16V4h12'),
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

/** A 35mm canister. Each use takes its colours from --can and --label. */
const CANISTER_SYMBOL = `<svg width="0" height="0" class="defs" aria-hidden="true"><symbol id="can" viewBox="0 0 100 150">
<rect x="37" y="0" width="26" height="16" rx="3" fill="#333"/><rect x="42" y="136" width="16" height="12" rx="2" fill="#333"/>
<rect x="84" y="22" width="13" height="108" rx="2" fill="#262626"/>
<rect x="12" y="20" width="74" height="112" style="fill:var(--can)"/><rect x="12" y="62" width="74" height="42" style="fill:var(--label)"/>
<rect x="20" y="20" width="9" height="112" fill="#fff" opacity=".28"/><rect x="70" y="20" width="16" height="112" opacity=".22"/>
<rect x="8" y="11" width="82" height="12" rx="4" fill="#3d3d3d"/><rect x="8" y="128" width="82" height="12" rx="4" fill="#3d3d3d"/>
</symbol></svg>`;

/** A 90s point-and-shoot, seen from the front. The iris, flash, counter and button move when it fires. */
const CAMERA = `<svg viewBox="0 0 420 262" aria-hidden="true">
<rect class="cam-button" x="66" y="8" width="60" height="34" rx="9" fill="#e8321f"/>
<rect x="8" y="28" width="404" height="226" rx="40" fill="#1c1c1f"/><path d="M8 100V68a40 40 0 0 1 40-40h324a40 40 0 0 1 40 40v32z" fill="#303035"/>
<path d="M8 100h404" stroke="#0c0c0d" stroke-width="3"/>
<path d="M34 128v92M46 128v92M58 128v92M70 128v92" stroke="#2d2d31" stroke-width="5" stroke-linecap="round"/>
<rect x="92" y="50" width="54" height="34" rx="5" fill="#b9c4a4" stroke="#0c0c0d" stroke-width="4"/><text id="${ID.shotsLeft}" x="119" y="76" class="cam-count">36</text>
<rect x="182" y="46" width="66" height="40" rx="7" fill="#08080a"/><path d="M190 78l22-24h16l-22 24z" fill="#4d6f9c" opacity=".55"/>
<rect x="292" y="44" width="92" height="44" rx="8" fill="#0c0c0d"/><rect class="cam-flash" x="297" y="49" width="82" height="34" rx="4" fill="#cfd6d8"/>
<path d="M307 49v34M317 49v34M327 49v34M337 49v34M347 49v34M357 49v34M367 49v34" stroke="#8d979b" stroke-width="2"/>
<circle cx="215" cy="172" r="76" fill="#0c0c0d"/><circle cx="215" cy="172" r="68" fill="#3a3a40"/><circle cx="215" cy="172" r="59" fill="#141416"/>
<circle cx="215" cy="172" r="42" fill="#050506"/>
<path d="M215 130l36 21v42l-36 21-36-21v-42z" fill="none" stroke="#242428" stroke-width="2"/><path d="M215 172l0-42M215 172l36-21M215 172l36 21M215 172l0 42M215 172l-36 21M215 172l-36-21" stroke="#2c2c31" stroke-width="2"/>
<g class="cam-iris"><path d="M215 132l34.6 20v40l-34.6 20-34.6-20v-40z" fill="url(#glass)"/><ellipse cx="202" cy="154" rx="13" ry="8" fill="#fff" opacity=".5" transform="rotate(-35 202 154)"/></g>
<circle cx="352" cy="126" r="8" fill="#5b1a14"/><text x="343" y="226" class="cam-name">Schwartz</text>
<defs><radialGradient id="glass" cx=".4" cy=".35"><stop offset="0" stop-color="#7d8fd6"/><stop offset=".45" stop-color="#3b2a6b"/><stop offset="1" stop-color="#0b0a18"/></radialGradient></defs></svg>`;

export function buildGalleryBody(): string {
  return `${CANISTER_SYMBOL}
<a href="#${ID.grid}" class="skip-link">Skip to photos</a>

<header class="hero" data-tone="${HOUSE_TONE}">
  <h1>Stills <br class="tall">from <br class="wide">my <br class="tall">film camera</h1>
  <div class="reel">
    <div class="strip" id="${ID.strip}" aria-hidden="true"></div>
    <div class="developer" aria-hidden="true"></div>
    <button type="button" class="cartridge" id="${ID.cartridge}" disabled aria-label="Pause the film">
      <svg class="can" viewBox="0 0 100 150" aria-hidden="true"><use href="#can"/><text x="49" y="93">36</text><path class="can-pause" d="M39 73h7v20h-7zM52 73h7v20h-7z"/><path class="can-play" d="M41 72l19 11-19 11z"/></svg>
    </button>
  </div>
</header>

<main id="${ID.grid}" tabindex="-1"></main>

<div class="dock" role="group" aria-label="Gallery controls">
  <div class="dock-rolls" id="${ID.dockRolls}"></div>
  <button type="button" id="${ID.sheetToggle}" disabled aria-pressed="false">${ICON.sheet}<span>Contact sheet</span></button>
  <button type="button" id="${ID.mailToggle}" popovertarget="${ID.mail}" aria-label="Contact">${ICON.mail}</button>
  <button type="button" id="themeToggle" disabled aria-label="Toggle light/dark mode">${ICON.bulb}</button>
  <span class="dock-count" id="${ID.dockCount}" aria-hidden="true">S</span>
</div>
<div class="mail" id="${ID.mail}" popover aria-label="Contact">
  <a href="mailto:${CONTACT_EMAIL}">${ICON.mail}Write to me</a>
  <button type="button" id="${ID.copyEmail}" disabled>${ICON.copy}<span id="${ID.copyLabel}" aria-live="polite">Copy address</span></button>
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

<footer class="end" data-tone="${HOUSE_TONE}">
  <div class="table" id="${ID.table}"></div>
  <button type="button" class="camera" id="${ID.shutter}" disabled aria-label="Take a picture">${CAMERA}</button>
  <p class="hint" aria-hidden="true">Press the shutter</p>
  <p class="unseen" id="${ID.printed}" aria-live="polite"></p>
  <p class="end-legal"><span>A project by Aanjney</span> <span>&copy; ${new Date().getFullYear()}</span></p>
</footer>`;
}

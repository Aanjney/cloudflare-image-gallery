import { photoUrl } from './photos';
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

const credit = (file: string, title: string) =>
  `<a href="https://commons.wikimedia.org/wiki/File:${file}">${title}</a>`;

export function buildGalleryBody(): string {
  return `<a href="#${ID.grid}" class="skip-link">Skip to photos</a>

<header class="hero" data-tone="${HOUSE_TONE}">
  <h1>Stills <br class="tall">from <br class="wide">my <br class="tall">film camera</h1>
  <div class="reel">
    <div class="strip" id="${ID.strip}" aria-hidden="true"></div>
    <div class="developer" aria-hidden="true"></div>
    <button type="button" class="cartridge" id="${ID.cartridge}" disabled aria-label="Pause the film">
      <img src="${photoUrl('kodak-gold-large-v1.webp')}" width="466" height="800" alt="" />
      <svg class="film-toggle" viewBox="0 0 48 48" aria-hidden="true"><path class="film-pause" d="M17 15h5v18h-5zM26 15h5v18h-5z"/><path class="film-play" d="M19 14l15 10-15 10z"/></svg>
    </button>
  </div>
</header>

<main id="${ID.grid}" tabindex="-1"></main>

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
  <p class="credits">Film roll photos, cut out: ${credit('Kodak_ColorPlus_200_135_film_cartridge_and_box.jpg', 'ColorPlus')} and ${credit('Kodak_Ultramax_400_135_film_cartridge_and_box_(02).jpg', 'Ultramax')} by El Grafo, ${credit('Kodak_Gold_200.jpg', 'Gold')} by DYVER, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. ${credit('Leica_Contax_cartridges.jpg', 'Unlabelled roll')} by Runner1616, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</p>
</footer>`;
}

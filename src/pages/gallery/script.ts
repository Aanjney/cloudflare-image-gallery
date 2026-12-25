import { LIST_FRESH_SECONDS } from '../../app/cacheControl';
import { GALLERY_FIRST_PAGE_PATH } from '../../domain/contract';
import {
  GALLERY_GRID_DEFAULT_VARIANT,
  GALLERY_GRID_VARIANTS,
  buildBrowserImageUrlHelper,
} from '../../domain/imageVariants';
import type { ListResponse } from '../../types';
import {
  emitBrowserByIdHelper,
  emitBrowserFetchHelper,
  emitBrowserPageWalker,
  emitBrowserTitleCase,
  wrapClientIife,
} from '../shared/script';
import { emitThemeToggle } from '../shared/theme';
import { CLS, CONTACT_EMAIL, ICON, ID, STRIP_SIZES } from './markup';
import { ROLL_PHOTOS } from './photos';
import { SERVICE_WORKER_ON, SERVICE_WORKER_PATH } from './serviceWorker';
import { SPARE_TONES, STOCKS, THEME_COLORS } from './stocks';

/** The first page of photos and when the index listed them, in epoch milliseconds. */
export type ListedPage = ListResponse & { listedAt: number };

/**
 * JSON inside a script tag. Escaping "<" stops a caption from closing the tag. The two line
 * separators count as line starts, where the page builder strips comments and indentation.
 */
const inlineJson = (value: unknown) =>
  JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');

/** Only what the page shows, because it ships inside the HTML. */
const toBrowserPage = ({ items, cursor, listedAt }: ListedPage) => ({
  cursor,
  listedAt,
  items: items.map(
    ({ id, width, height, alt, placeholder, cameraBody, filmStock, location, year }) => ({
      id,
      width,
      height,
      alt,
      placeholder,
      cameraBody,
      filmStock,
      location,
      year,
    }),
  ),
});

/** `stripIds` are the photos the page preloads, in the order the strip shows them. */
export function buildGalleryScript(
  firstPage: ListedPage | null = null,
  stripIds: string[] = [],
): string {
  return wrapClientIife(`${emitBrowserByIdHelper()}
${buildBrowserImageUrlHelper()}
${emitBrowserFetchHelper()}
${emitBrowserPageWalker()}
${emitBrowserTitleCase()}
${emitThemeToggle(THEME_COLORS)}

  const FIRST_PAGE = ${inlineJson(firstPage && toBrowserPage(firstPage))};
  const STRIP_IDS = ${inlineJson(stripIds)};
  /* The service worker removes the image preloads from the page it saves. */
  const isSavedPage = STRIP_IDS.length > 0 && !document.querySelector('link[as=image]');
  /* The edge can also hand out an older page. Either way the script then asks for the current list. */
  const isOldPage = !!FIRST_PAGE && (isSavedPage || Math.abs(Date.now() - FIRST_PAGE.listedAt) > ${LIST_FRESH_SECONDS * 1000});
  const STOCKS = ${JSON.stringify(STOCKS)};
  const SPARE_TONES = ${JSON.stringify(SPARE_TONES)};
  const DEFAULT_VARIANT = ${JSON.stringify(GALLERY_GRID_DEFAULT_VARIANT)};
  const VARIANTS = ${JSON.stringify(GALLERY_GRID_VARIANTS)};
  const CONTACT_EMAIL = ${JSON.stringify(CONTACT_EMAIL)};
  const STRIP_SIZES = ${JSON.stringify(STRIP_SIZES)};
  const STRIP_SPEED = 38;
  /* Scrolling pulls the film faster, up to this many times. */
  const STRIP_MAX_RATE = 10;
  /* One perforation. A frame advance must be a multiple, or the holes jump when a frame is reused. */
  const PERFORATION = 22;
  const ROLL_LENGTH = 36;
  const MAX_PRINTS = 14;
  /* Also keeps the flash under three a second, the limit for photosensitive viewers. */
  const SHOT_MS = 450;
  /* The strip is the first screen. On slow links it gets the bandwidth first, for at most this long. */
  const STRIP_TIMEOUT_MS = 2500;
  const LOUPE_ZOOM = 3;
  const LOUPE_RADIUS = 120;

  const grid = byId('${ID.grid}');
  const strip = byId('${ID.strip}');
  const dockRolls = byId('${ID.dockRolls}');
  const dockCount = byId('${ID.dockCount}');
  const sheetToggle = byId('${ID.sheetToggle}');
  const shutter = byId('${ID.shutter}');
  const cartridge = byId('${ID.cartridge}');
  const table = byId('${ID.table}');
  const end = shutter.parentElement;
  const shotsLeft = byId('${ID.shotsLeft}');
  const loupe = byId('${ID.loupe}');
  const loupeImg = loupe.querySelector('img');
  const carousel = byId('${ID.carousel}');
  const stage = byId('${ID.carouselStage}');
  const cImg = byId('${ID.carouselImg}');
  const cPlace = byId('${ID.carouselPlace}');
  const cDetails = byId('${ID.carouselDetails}');
  const cCounter = byId('${ID.carouselCounter}');
  const copyLabel = byId('${ID.copyLabel}');

  const connection = navigator.connection || {};
  const isSlowLink = !!connection.saveData || /2g/.test(connection.effectiveType || '');
  /* Frames load at most 2x density, or 1x on a slow link. A 3x phone would fetch about 3 times the bytes for little visible gain,
     and its pixels are so small that 1.75x looks the same as 2x, which often needs the next larger image. */
  const maxDensity = isSlowLink ? 1 : devicePixelRatio > 2.5 ? 1.75 : 2;
  const densityCut = Math.max(1, devicePixelRatio / maxDensity);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* Rolls in page order. Each holds its places, and each place its photos. */
  const rolls = [];
  /* Every photo in page order. The viewer walks this. */
  let order = [];
  let currentId = null;
  const frames = new Map();
  const known = new Set();
  const preloaded = new Map();

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  const sizesFor = (cssWidth) => Math.ceil(cssWidth / densityCut) + 'px';
  function setSources(img, id, sizes) {
    img.sizes = sizes;
    img.srcset = VARIANTS.map((v) => imageUrl(id, v) + ' ' + v.width + 'w').join(', ');
    img.src = imageUrl(id, DEFAULT_VARIANT);
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /* Runs update inside a view transition where that is supported and wanted. */
  let lastMorph = 0;
  const named = new Set();
  function nameForMorph(node, name) {
    node.style.viewTransitionName = name;
    named.add(node);
  }
  function clearMorph() {
    named.forEach((node) => { node.style.viewTransitionName = ''; });
    named.clear();
    document.documentElement.classList.remove('dark-switch');
  }
  /* prepare marks the old state. A morph that starts during another one ends it, and only the last cleans up. */
  function morph(prepare, update) {
    if (!document.startViewTransition || calm.matches) return update();
    const id = ++lastMorph;
    clearMorph();
    prepare();
    const transition = document.startViewTransition(update);
    transition.ready.catch(() => {});
    const done = () => { if (id === lastMorph) clearMorph(); };
    transition.finished.then(done, done);
  }

  /* ---- Photos ---- */

  let rollCount = 0;
  function rollFor(item) {
    const raw = (item.filmStock || '').trim();
    const stock = STOCKS.find((s) => raw.toUpperCase().includes(s.match));
    const name = stock ? stock.name : titleCase(raw) || 'Loose frames';
    let roll = rolls.find((r) => r.name === name);
    if (roll) return roll;
    const spares = rolls.filter((r) => r.rank === STOCKS.length).length;
    roll = {
      name,
      label: stock ? [stock.maker, stock.name, stock.iso].join(' ') : name,
      photo: (stock && stock.photo) || ${JSON.stringify(ROLL_PHOTOS.unlabelled)},
      tone: stock ? stock.tone : SPARE_TONES[spares % SPARE_TONES.length],
      rank: stock ? STOCKS.indexOf(stock) : STOCKS.length,
      number: ++rollCount,
      places: [],
    };
    rolls.push(roll);
    return roll;
  }

  function addItems(items) {
    items.forEach((item) => {
      item.place = titleCase((item.location || '').trim());
      const roll = rollFor(item);
      item.roll = roll;
      let place = roll.places.find((p) => p.name === item.place);
      if (!place) roll.places.push((place = { name: item.place, items: [], isNew: true }));
      place.items.push(item);
    });
    rolls.sort((a, b) => a.rank - b.rank);
    /* Places already on the page keep their order, so a later page never moves what someone is looking at. */
    rolls.forEach((roll) => {
      const fresh = roll.places.filter((place) => place.isNew).sort((a, b) => b.items.length - a.items.length);
      roll.places = roll.places.filter((place) => !place.isNew).concat(fresh);
      fresh.forEach((place) => { place.isNew = false; });
    });
    order = rolls.flatMap((roll) => roll.places.flatMap((place) => place.items));
  }


  function rollPhoto(roll) {
    const img = el('img', 'can');
    img.loading = 'lazy';
    img.width = roll.photo.width;
    img.height = 300;
    img.src = roll.photo.src;
    img.alt = '';
    return img;
  }

  function buildRoll(roll) {
    const section = el('section', 'roll');
    section.id = 'roll-' + roll.number;
    section.dataset.tone = roll.tone;
    const head = el('div', 'roll-head');
    const title = el('h2', '', roll.name);
    title.style.setProperty('--len', Math.max(roll.name.length, 6));
    const open = el('button', 'roll-open');
    open.type = 'button';
    open.innerHTML = ${JSON.stringify(ICON.carousel)};
    open.title = 'Flip through ' + roll.name;
    open.setAttribute('aria-label', open.title);
    open.addEventListener('click', () => {
      const first = playlistOf(roll)[0];
      launch(first, { roll, focus: open });
    });
    head.append(rollPhoto(roll), title, open);
    roll.wall = el('div', 'wall');
    section.append(head, roll.wall);
    roll.section = section;
    middle.observe(section);

    const link = el('a');
    link.href = '#' + section.id;
    link.dataset.tone = roll.tone;
    link.setAttribute('aria-label', roll.name);
    link.title = roll.name;
    link.append(rollPhoto(roll));
    roll.link = link;
  }

  function buildFrame(item) {
    const frame = el('button', 'frame');
    frame.type = 'button';
    frame.dataset.id = item.id;
    const ratio = item.width && item.height ? item.width / item.height : 1.5;
    item.ratio = ratio;
    frame.style.setProperty('--ar', ratio.toFixed(4));
    if (item.placeholder) frame.style.setProperty('--ph', item.placeholder);
    const shot = el('span', 'shot');
    const img = el('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = item.alt || 'Film photograph';
    img.addEventListener('load', () => frame.classList.add('loaded'));
    shot.append(img);
    const cap = el('span', 'cap');
    cap.append(el('span', '', item.place), el('span', '', item.year));
    frame.append(shot, cap);
    frames.set(item.id, { frame, shot, img });
  }

  /* Inserts what is missing and leaves nodes in place. Reinserting one would drop its focus and replay its animation. */
  function fill(parent, nodes) {
    let next = parent.firstChild;
    nodes.forEach((node) => {
      if (node === next) next = next.nextSibling;
      else parent.insertBefore(node, next);
    });
  }

  /* One roll per task, so taps and scrolling get their turn on slow phones. */
  async function layOut() {
    for (let i = 0; i < rolls.length; i++) {
      if (i) await new Promise((resolve) => setTimeout(resolve));
      const roll = rolls[i];
      if (!roll.section) buildRoll(roll);
      fill(roll.wall, playlistOf(roll).map((item) => frames.get(item.id).frame));
      fill(grid, rolls.slice(0, i + 1).map((r) => r.section));
    }
    fill(dockRolls, rolls.map((roll) => roll.link));
    grid.removeAttribute('aria-busy');
    shutter.disabled = sheetToggle.disabled = cartridge.disabled = false;
  }

  /* Reads every width first, then writes, so the browser lays out once. */
  function loadFrames(items) {
    items
      .map((item) => [frames.get(item.id).img, item.id, frames.get(item.id).shot.getBoundingClientRect().width])
      .forEach(([img, id, width]) => setSources(img, id, sizesFor(width)));
  }

  /* ---- The film strip ---- */

  const reel = { items: [], next: 0, step: 0, width: 0, rate: 1, visible: false, advance: null };
  reel.paused = calm.matches || isSlowLink;

  /* The last photos the strip showed, newest first. A page saved by the service worker has no
     preloads. It starts with these, because the browser still has their images. */
  const MEMORY_KEY = 'strip';
  const MEMORY_SIZE = 6;
  function remembered() {
    try { return JSON.parse(localStorage.getItem(MEMORY_KEY)) || []; } catch (e) { return []; }
  }
  strip.addEventListener('load', ({ target: { dataset: { id } } }) => {
    const ids = [id].concat(remembered().filter((other) => other !== id)).slice(0, MEMORY_SIZE);
    try { localStorage.setItem(MEMORY_KEY, JSON.stringify(ids)); } catch (e) {}
  }, true);

  /* Shows the placeholder colour instead of a broken image. */
  strip.addEventListener('error', ({ target }) => {
    target.removeAttribute('srcset');
    target.removeAttribute('src');
  }, true);

  function showOnStrip(img) {
    /* Every photo it knew was deleted or edited. */
    if (!reel.items.length) { reel.items = shuffle(order.slice()); reel.next = 0; }
    const item = reel.items[reel.next++ % reel.items.length];
    /* Later pages join the queue on the next lap. */
    if (reel.next % reel.items.length === 0) { reel.items = shuffle(order.slice()); reel.next = 0; }
    img.dataset.id = item.id;
    img.removeAttribute('srcset');
    img.removeAttribute('src');
    img.style.background = item.placeholder || '';
    setSources(img, item.id, STRIP_SIZES);
  }

  function fillStrip() {
    if (!reel.items.length) {
      /* The first two places wait in the canister. The preloaded photos go right behind them, where they show. */
const saved = isSavedPage ? remembered() : [];
      const ids = saved.length ? saved : STRIP_IDS;
      const rest = shuffle(order.filter((item) => !ids.includes(item.id)));
      reel.items = rest.splice(0, 2).concat(ids.map((id) => order.find((item) => item.id === id)).filter(Boolean), rest);
    }
    strip.replaceChildren(el('img'));
    reel.width = strip.firstChild.getBoundingClientRect().width;
    reel.step = Math.ceil((reel.width + 8) / PERFORATION) * PERFORATION;
    if (reel.advance) reel.advance.cancel();
    reel.advance = null;
    strip.style.setProperty('--step', reel.step + 'px');
    const imgs = Array.from({ length: Math.ceil(innerWidth / reel.step) + 2 }, () => {
      const img = el('img');
      img.alt = '';
      img.decoding = 'async';
      return img;
    });
    strip.replaceChildren(...imgs);
    return new Promise((resolve) => {
      let left = 0;
      imgs.forEach((img, i) => {
        /* The first two wait in the canister. */
        if (i > 1) {
          left++;
          img.fetchPriority = 'high';
          const settle = () => --left === 0 && resolve();
          img.addEventListener('load', settle, { once: true });
          img.addEventListener('error', settle, { once: true });
        }
        showOnStrip(img);
      });
      setTimeout(resolve, STRIP_TIMEOUT_MS);
    });
  }

  /* Moves the film by one frame. The browser's compositor runs it, so script only works between frames. */
  function advanceFilm() {
    const advance = strip.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(' + reel.step + 'px)' }],
      { duration: (reel.step / STRIP_SPEED) * 1000, fill: 'forwards' },
    );
    advance.updatePlaybackRate(reel.rate);
    advance.onfinish = () => {
      /* The frame that left on the right goes back into the canister with the next photo. */
      const img = strip.lastElementChild;
      strip.prepend(img);
      img.fetchPriority = 'auto';
      showOnStrip(img);
      advance.cancel();
      advanceFilm();
    };
    reel.advance = advance;
  }
  function runFilm() {
    if (!reel.step) return;
    if (reel.paused || !reel.visible || carousel.open) {
      if (reel.advance) reel.advance.pause();
    } else if (reel.advance) reel.advance.play();
    else advanceFilm();
  }
  function setFilmPaused(paused) {
    reel.paused = paused;
    cartridge.classList.toggle('paused', paused);
    cartridge.setAttribute('aria-label', paused ? 'Play the film' : 'Pause the film');
    runFilm();
  }
  setFilmPaused(reel.paused);
  cartridge.addEventListener('click', () => setFilmPaused(!reel.paused));
  new IntersectionObserver((entries) => {
    reel.visible = entries[entries.length - 1].isIntersecting;
    runFilm();
  }).observe(cartridge);
  function setFilmRate(rate) {
    reel.rate = rate;
    if (reel.advance) reel.advance.updatePlaybackRate(rate);
  }
  let lastScroll = scrollY;
  let coast = 0;
  document.addEventListener('scroll', () => {
    if (reel.visible) setFilmRate(Math.min(1 + Math.abs(scrollY - lastScroll) / 6, STRIP_MAX_RATE));
    lastScroll = scrollY;
    clearTimeout(coast);
    coast = setTimeout(setFilmRate, 120, 1);
  }, { passive: true });
  let resizeTimer = 0;
  let stripFor = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      /* Phones also resize when the address bar hides. That leaves the frames as they are. */
      if (!reel.step) return;
      const frameWidth = strip.firstElementChild.getBoundingClientRect().width;
      if (innerWidth === stripFor && frameWidth === reel.width) return;
      stripFor = innerWidth;
      fillStrip();
      runFilm();
    }, 200);
  });
  strip.addEventListener('click', (e) => {
    const item = order.find((candidate) => candidate.id === e.target.dataset.id);
    if (item) launch(item, { node: e.target, focus: cartridge });
  });

  /* ---- What is on screen ---- */

  const seen = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('seen');
      seen.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });

  /* Whatever crosses the middle of the screen: a roll lights its canister, a frame sets the counter. */
  const middle = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      const roll = rolls.find((r) => r.section === target);
      if (roll) {
        if (isIntersecting) roll.link.setAttribute('aria-current', 'true');
        else roll.link.removeAttribute('aria-current');
      } else if (isIntersecting) {
        const index = order.findIndex((item) => item.id === target.dataset.id);
        dockCount.textContent = String(index + 1).padStart(2, '0');
      }
    });
  }, { rootMargin: '-50% 0px -50% 0px' });

  /* ---- Loading ---- */

  let stripSettled = null;
  let work = Promise.resolve();
  const later = (step) => { work = work.then(step); };

  async function addPage(items) {
    /* Pages can overlap when photos are added or deleted between requests. */
    const page = shuffle(items.filter((item) => !known.has(item.id) && known.add(item.id)));
    if (!page.length) return;
    addItems(page);
    /* The controls use every photo in the order, so all frames exist before layOut lets a tap in. */
    page.forEach(buildFrame);
    stripSettled = stripSettled || fillStrip();
    runFilm();
    await layOut();
    page.forEach((item) => {
      const { frame } = frames.get(item.id);
      seen.observe(frame);
      middle.observe(frame);
    });
    /* The top of the first photo already shows under the strip on phones. */
    frames.get(order[0].id).img.fetchPriority = 'high';
    stripSettled.then(() => loadFrames(page.filter((item) => frames.has(item.id))));
    if (!prints) nearEnd.observe(end);
    if (carousel.open) showDetails();
  }

  function removeItem(item) {
    const { id, roll } = item;
    const { frame } = frames.get(id);
    seen.unobserve(frame);
    middle.unobserve(frame);
    frame.remove();
    frames.delete(id);
    preloaded.delete(id);
    known.delete(id);
    order = order.filter((other) => other !== item);
    reel.items = reel.items.filter((other) => other !== item);
    [...table.children].forEach((print) => { if (print.dataset.id === id) print.remove(); });
    pile = pile.filter((other) => other !== item);
    nextPrint = null;
    roll.places.forEach((place) => { place.items = place.items.filter((other) => other !== item); });
    roll.places = roll.places.filter((place) => place.items.length);
    if (roll.places.length) return;
    middle.unobserve(roll.section);
    roll.section.remove();
    roll.link.remove();
    rolls.splice(rolls.indexOf(roll), 1);
  }

  const SHOWN_FIELDS = ['width', 'height', 'alt', 'placeholder', 'cameraBody', 'filmStock', 'location', 'year'];
  const isUnchanged = (a, b) => b && SHOWN_FIELDS.every((field) => (a[field] || '') === (b[field] || ''));

  /* Makes an older page match the current list. An edited photo leaves and comes back in its new place. */
  async function update(items) {
    if (carousel.open) await new Promise((resolve) => carousel.addEventListener('close', resolve, { once: true }));
    const current = new Map(items.map((item) => [item.id, item]));
    const focusedId = grid.contains(document.activeElement) && document.activeElement.dataset.id;
    order.filter((item) => !isUnchanged(item, current.get(item.id))).forEach(removeItem);
    await addPage(items);
    if (!order.length) {
      if (reel.advance) reel.advance.cancel();
      reel.advance = null;
      reel.step = 0;
      strip.replaceChildren();
      shutter.disabled = sheetToggle.disabled = cartridge.disabled = true;
      return;
    }
    if (frames.has(focusedId)) frames.get(focusedId).frame.focus({ preventScroll: true });
    [...strip.children].forEach((img) => { if (!frames.has(img.dataset.id)) showOnStrip(img); });
  }

  function readList(onItems, firstPage) {
    let failed = false;
    return forEachImagePage(${JSON.stringify(GALLERY_FIRST_PAGE_PATH)}, onItems, () => { failed = true; }, undefined, firstPage).then(() => failed);
  }

  async function start() {
    let failed = await readList((items) => later(() => addPage(items)), FIRST_PAGE);
    if (isOldPage) {
      /* The photos on screen download first. */
      await work;
      await stripSettled;
      const items = [];
      failed = await readList((page) => items.push(...page));
      /* Without an answer the older page stays. That is also how the page works offline. */
      if (!failed) later(() => update(items));
    }
    await work;
    if (order.length) return;
    grid.removeAttribute('aria-busy');
    grid.append(el('p', 'message', failed ? "Photos didn't load. Refresh the page to try again." : 'No photos yet.'));
  }

  /* ---- Viewer ---- */

  /* What opened the viewer: a grid frame, a strip or table photo (node), or a roll's button (roll). */
  let opener = {};
  const playlistOf = (roll) => roll.places.flatMap((place) => place.items);
  const playlist = () => (opener.roll ? playlistOf(opener.roll) : order);
  const at = (offset) => {
    const list = playlist();
    const index = list.findIndex((item) => item.id === currentId);
    return list[(index + offset + list.length * 2) % list.length];
  };

  /* The viewer has no density cap, so a dense phone shows the grid image until the sharper one loads. */
  function preload(item) {
    if (preloaded.has(item.id)) return preloaded.get(item.id);
    const img = new Image();
    img.sizes = Math.ceil(Math.min(innerWidth * 0.95, innerHeight * 0.8 * item.ratio)) + 'px';
    img.srcset = VARIANTS.map((v) => imageUrl(item.id, v) + ' ' + v.width + 'w').join(', ');
    img.src = imageUrl(item.id, DEFAULT_VARIANT);
    preloaded.set(item.id, img);
    return img;
  }

  function showDetails() {
    const item = at(0);
    const list = playlist();
    const place = item.place || item.roll.name;
    cPlace.textContent = place;
    cPlace.style.setProperty('--len', Math.max(place.length, 8));
    cDetails.textContent = [item.filmStock ? item.roll.label : '', [titleCase(item.cameraBody || ''), item.year].filter(Boolean).join(', ')].filter(Boolean).join('\\n');
    cCounter.textContent = String(list.indexOf(item) + 1).padStart(2, '0') + ' / ' + String(list.length).padStart(2, '0');
  }

  function show(item) {
    currentId = item.id;
    showDetails();
    carousel.dataset.tone = item.roll.tone;
    carousel.style.setProperty('--ar', item.ratio.toFixed(4));
    carousel.style.setProperty('--ph', item.placeholder || '#222');
    cImg.alt = item.alt || 'Film photograph';

    const full = preload(item);
    const showFull = () => {
      if (currentId !== item.id) return;
      cImg.srcset = full.srcset;
      cImg.sizes = full.sizes;
      cImg.src = full.src;
      cImg.classList.remove('loading');
      carousel.removeAttribute('aria-busy');
      (isSlowLink ? [1] : [1, -1, 2]).forEach((offset) => preload(at(offset)));
    };
    if (full.complete && full.naturalWidth > 0) return showFull();
    const { img } = frames.get(item.id);
    cImg.removeAttribute('srcset');
    if (img.complete && img.naturalWidth > 0) cImg.src = img.currentSrc;
    else cImg.removeAttribute('src');
    cImg.classList.add('loading');
    carousel.setAttribute('aria-busy', 'true');
    full.decode().then(showFull, showFull);
  }

  function step(by) {
    show(at(by));
    stage.style.transform = '';
    if (!calm.matches && cImg.animate) {
      cImg.animate(
        [{ transform: 'translateX(' + by * 12 + 'vw)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' },
      );
    }
  }

  /* The photo and the viewer image share a name for one transition, so one grows out of the other. */
  function swap(from, to, update) {
    morph(
      () => { if (from && to) nameForMorph(from, 'photo'); },
      () => {
        clearMorph();
        if (from && to) nameForMorph(to, 'photo');
        update();
      },
    );
  }

  function launch(item, from) {
    swap(from.node, cImg, () => {
      hideLoupe();
      opener = { id: item.id, ...from };
      show(item);
      document.documentElement.style.overflow = 'hidden';
      carousel.showModal();
      runFilm();
    });
  }

  function closeViewer() {
    if (!carousel.open) return;
    const { frame, shot } = frames.get(currentId);
    const { inGrid, id, focus } = opener;
    /* From the grid, close onto the photo shown last. From elsewhere, go back to where the visitor was. */
    const node = inGrid ? shot : id === currentId && opener.node;
    swap(node && cImg, node, () => {
      carousel.close();
      if (inGrid) {
        const { top, bottom } = frame.getBoundingClientRect();
        if (top < 0 || bottom > innerHeight) frame.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      (inGrid ? frame : focus).focus({ preventScroll: true });
      runFilm();
    });
  }

  /* The full photo starts loading while the finger or button is still down, or the mouse rests on a frame. */
  const itemAt = (target) => {
    const frame = target.closest('.frame');
    return frame && order.find((item) => item.id === frame.dataset.id);
  };
  let restTimer = 0;
  grid.addEventListener('pointerover', (e) => {
    clearTimeout(restTimer);
    if (e.pointerType !== 'mouse' || isSlowLink) return;
    const item = itemAt(e.target);
    if (item) restTimer = setTimeout(preload, 80, item);
  });
  grid.addEventListener('pointerdown', (e) => {
    const item = e.isPrimary && itemAt(e.target);
    if (!item || preloaded.has(item.id)) return;
    const img = preload(item);
    /* The press became a scroll. */
    grid.addEventListener('pointercancel', () => {
      if (img.naturalWidth || carousel.open) return;
      img.srcset = '';
      img.src = '';
      preloaded.delete(item.id);
    }, { once: true });
  });
  grid.addEventListener('click', (e) => {
    const frame = e.target.closest('.frame');
    if (!frame) return;
    const item = order.find((candidate) => candidate.id === frame.dataset.id);
    launch(item, { node: frames.get(item.id).shot, inGrid: true });
  });
  carousel.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
  /* Escape would close the dialog without the transition. */
  carousel.addEventListener('cancel', (e) => { e.preventDefault(); closeViewer(); });
  stage.addEventListener('click', (e) => { if (e.target === stage) closeViewer(); });
  document.querySelector('.${CLS.carouselClose}').addEventListener('click', closeViewer);
  document.querySelector('.${CLS.carouselPrev}').addEventListener('click', () => step(-1));
  document.querySelector('.${CLS.carouselNext}').addEventListener('click', () => step(1));
  document.addEventListener('keydown', (e) => {
    if (!carousel.open) return;
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });

  /* The photo follows the finger, then moves on or springs back. A second finger means pinch zoom. */
  let touch = null;
  const zoom = window.visualViewport;
  const isZoomed = () => !!zoom && zoom.scale > 1.01;
  /* A zoomed photo pans in every direction instead of swiping. */
  if (zoom) zoom.addEventListener('resize', () => { carousel.style.touchAction = isZoomed() ? 'auto' : ''; });
  const travel = (e) => {
    const t = e.changedTouches[0];
    return { x: t.clientX - touch.x, y: t.clientY - touch.y };
  };
  const endTouch = () => { touch = null; stage.style.transform = ''; };
  carousel.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1 || isZoomed()) return endTouch();
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  carousel.addEventListener('touchmove', (e) => {
    if (!touch) return;
    const { x, y } = travel(e);
    if (Math.abs(x) > Math.abs(y)) stage.style.transform = 'translateX(' + x + 'px)';
  }, { passive: true });
  carousel.addEventListener('touchend', (e) => {
    if (!touch) return;
    const { x, y } = travel(e);
    endTouch();
    if (Math.abs(x) > Math.abs(y) && Math.abs(x) > 40) step(x < 0 ? 1 : -1);
  });
  carousel.addEventListener('touchcancel', endTouch);

  /* ---- Contact sheet and loupe ---- */

  function hideLoupe() { loupe.classList.remove('on'); }

  sheetToggle.addEventListener('click', () => {
    const on = !document.body.classList.contains('sheet');
    /* The page height changes a lot, so hold on to what is on screen: the footer, or a photo. The hero does not move. */
    const footerTop = end.getBoundingClientRect().top;
    const inHero = grid.getBoundingClientRect().top > innerHeight / 2;
    const anchor = footerTop > innerHeight / 2 && order.map((item) => frames.get(item.id).frame).find((frame) => frame.getBoundingClientRect().bottom > innerHeight / 3);
    const visible = [...frames].filter(([, { shot }]) => {
      const box = shot.getBoundingClientRect();
      return box.bottom > 0 && box.top < innerHeight;
    });
    /* Each named frame costs a snapshot, so only those on screen fly. */
    const prepare = () => visible.forEach(([id, { shot }]) => nameForMorph(shot, 'f-' + id));
    morph(prepare, () => {
      document.body.classList.toggle('sheet', on);
      sheetToggle.setAttribute('aria-pressed', String(on));
      hideLoupe();
      if (anchor && !inHero) anchor.scrollIntoView({ block: 'center', behavior: 'instant' });
      else if (!inHero) scrollBy({ top: end.getBoundingClientRect().top - footerTop, behavior: 'instant' });
      /* Measures, so it has to follow the class change. */
      if (!on) loadFrames(order);
    });
  });

  let pointer = null;
  let loupeId = null;
  function drawLoupe() {
    const { x, y, target } = pointer;
    pointer = null;
    const frame = target.closest && target.closest('.frame');
    if (!frame || !document.body.classList.contains('sheet')) return hideLoupe();
    const { shot, img } = frames.get(frame.dataset.id);
    const box = shot.getBoundingClientRect();
    const width = box.width * LOUPE_ZOOM;
    if (loupeId !== frame.dataset.id) {
      loupeId = frame.dataset.id;
      loupeImg.style.background = 'url("' + img.currentSrc + '") 0 0/100% 100%';
      setSources(loupeImg, loupeId, sizesFor(width));
      loupeImg.style.width = width + 'px';
      loupeImg.style.height = box.height * LOUPE_ZOOM + 'px';
    }
    loupeImg.style.transform =
      'translate(' + (LOUPE_RADIUS - (x - box.left) * LOUPE_ZOOM) + 'px,' + (LOUPE_RADIUS - (y - box.top) * LOUPE_ZOOM) + 'px)';
    loupe.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    loupe.classList.add('on');
  }
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !document.body.classList.contains('sheet')) return;
    if (!pointer) requestAnimationFrame(drawLoupe);
    pointer = { x: e.clientX, y: e.clientY, target: e.target };
  }, { passive: true });
  document.addEventListener('scroll', hideLoupe, { passive: true });

  /* ---- The camera ---- */

  /* Print centres in percent of the table, clear of the camera: beside and above it on wide screens, only above it on tall ones. */
  const WIDE_SLOTS = [[13, 22], [87, 24], [12, 70], [88, 70], [34, 18], [66, 17], [14, 48], [86, 52], [50, 20], [24, 34], [76, 36]];
  const TALL_SLOTS = [[27, 18], [73, 22], [30, 52], [72, 58], [50, 34], [22, 80], [78, 84], [50, 72]];
  let shots = ROLL_LENGTH;
  let prints = 0;
  let pile = [];
  let nextPrint = null;
  let shooting = false;

  /* Built one ahead, so its photo is loaded by the time the shutter fires. */
  function buildPrint() {
    if (!pile.length) pile = shuffle(order.slice());
    const item = pile.pop();
    const print = el('button', 'print');
    print.dataset.id = item.id;
    print.type = 'button';
    print.style.setProperty('--ar', item.ratio.toFixed(4));
    print.style.setProperty('--k', item.ratio < 1 ? 0.72 : 1);
    const shot = el('span', 'shot');
    const img = el('img');
    img.alt = item.alt || 'Film photograph';
    img.decoding = 'async';
    shot.append(img);
    print.append(shot, el('b', '', [item.place, item.year].filter(Boolean).join(', ') || item.roll.name));
    print.addEventListener('click', () => launch(item, { node: shot, focus: print }));
    setSources(img, item.id, sizesFor(item.ratio < 1 ? 170 : 236));
    return print;
  }

  function dropPrint(fresh) {
    const print = nextPrint || buildPrint();
    const box = table.getBoundingClientRect();
    const from = shutter.getBoundingClientRect();
    const slots = innerWidth > innerHeight * 0.8 ? WIDE_SLOTS : TALL_SLOTS;
    const [x, y] = slots[prints++ % slots.length].map((n) => n + Math.random() * 6 - 3);
    const set = (name, value) => print.style.setProperty(name, value);
    set('--x', x);
    set('--y', y);
    set('--r', (Math.random() * 18 - 9).toFixed(1));
    set('--dx', from.left + from.width / 2 - box.left - (box.width * x) / 100 + 'px');
    set('--dy', from.top + from.height / 2 - box.top - (box.height * y) / 100 + 'px');
    if (fresh) print.classList.add('fresh');
    table.append(print);
    if (table.children.length > MAX_PRINTS) table.firstElementChild.remove();
    nextPrint = buildPrint();
    return print;
  }

  function setShots(n) {
    shots = n;
    shotsLeft.textContent = String(n).padStart(2, '0');
  }

  /* An empty camera winds its film back and starts a new roll. */
  function rewind() {
    if (calm.matches) return setShots(ROLL_LENGTH);
    end.classList.add('winding');
    const timer = setInterval(() => {
      setShots(shots + 1);
      if (shots < ROLL_LENGTH) return;
      clearInterval(timer);
      end.classList.remove('winding');
    }, 45);
  }

  shutter.addEventListener('click', () => {
    if (shooting || end.classList.contains('winding')) return;
    shooting = true;
    setShots(shots - 1);
    end.classList.add('flash');
    shutter.classList.add('snap');
    setTimeout(() => {
      const print = dropPrint(true);
      byId('${ID.printed}').textContent = 'Printed ' + print.textContent;
    }, 160);
    setTimeout(() => {
      shooting = false;
      end.classList.remove('flash');
      shutter.classList.remove('snap');
      if (!shots) rewind();
    }, SHOT_MS);
  });

  const nearEnd = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting) || !order.length) return;
    nearEnd.disconnect();
    /* A few prints are already on the table, so it is clear what the camera does. */
    for (let i = 0; i < 4; i++) dropPrint(false);
  }, { rootMargin: '800px 0px' });

  /* ---- Focus ring ---- */

  /* Opening and closing the viewer moves focus in code, and browsers then draw the ring even after a tap. */
  const root = document.documentElement;
  document.addEventListener('pointerdown', () => root.classList.add('by-pointer'), true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab') root.classList.remove('by-pointer'); }, true);

  /* ---- Theme and contact ---- */

  initThemeToggle((apply) => {
    const box = byId('themeToggle').getBoundingClientRect();
    root.style.setProperty('--x', box.left + box.width / 2 + 'px');
    root.style.setProperty('--y', box.top + box.height / 2 + 'px');
    morph(() => root.classList.add('dark-switch'), apply);
  });

  byId('themeToggle').disabled = byId('${ID.copyEmail}').disabled = false;
  /* Browsers without popovers go straight to the mail app. */
  if (!('popover' in document.documentElement)) {
    byId('${ID.mailToggle}').addEventListener('click', () => { location.href = 'mailto:' + CONTACT_EMAIL; });
  }
  byId('${ID.copyEmail}').addEventListener('click', () => {
    navigator.clipboard.writeText(CONTACT_EMAIL).then(() => {
      copyLabel.textContent = 'Copied';
      setTimeout(() => { copyLabel.textContent = 'Copy address'; }, 1500);
    }).catch(() => { prompt('Copy email:', CONTACT_EMAIL); });
  });

  /* The title paints before the photos are laid out. A hidden tab gets no frames, so a timer backs it up. */
  let started = false;
  const begin = () => { if (!started) { started = true; start(); } };
  if (!FIRST_PAGE) begin();
  requestAnimationFrame(() => setTimeout(begin));
  setTimeout(begin, 250);

  /* ---- The next visit ---- */

  if (${SERVICE_WORKER_ON} && navigator.serviceWorker && !isSlowLink) {
    addEventListener('load', () => setTimeout(() => {
      navigator.serviceWorker.register(${JSON.stringify(SERVICE_WORKER_PATH)}).catch(() => {});
    }, 3000));
  }`);
}

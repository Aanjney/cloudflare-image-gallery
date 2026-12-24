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
  wrapClientIife,
} from '../shared/script';
import { emitThemeToggle } from '../shared/theme';
import { CLS, CONTACT_EMAIL, ID } from './markup';
import { SPARE_TONES, STOCKS, THEME_COLORS } from './stocks';

/** JSON inside a script tag. Escaping "<" stops a caption from closing the tag. */
const inlineJson = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c');

/** Only what the page shows, because it ships inside the HTML. */
const toBrowserPage = ({ items, cursor }: ListResponse) => ({
  cursor,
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

export function buildGalleryScript(firstPage: ListResponse | null = null): string {
  return wrapClientIife(`${emitBrowserByIdHelper()}
${buildBrowserImageUrlHelper()}
${emitBrowserFetchHelper()}
${emitBrowserPageWalker()}
${emitThemeToggle(THEME_COLORS)}

  const FIRST_PAGE = ${inlineJson(firstPage && toBrowserPage(firstPage))};
  const STOCKS = ${JSON.stringify(STOCKS)};
  const SPARE_TONES = ${JSON.stringify(SPARE_TONES)};
  const DEFAULT_VARIANT = ${JSON.stringify(GALLERY_GRID_DEFAULT_VARIANT)};
  const VARIANTS = ${JSON.stringify(GALLERY_GRID_VARIANTS)};
  const CONTACT_EMAIL = ${JSON.stringify(CONTACT_EMAIL)};
  /* Must match the furthest the pull animation moves the strip. */
  const STRIP_TRAVEL = Math.min(innerWidth * 0.45, 420);
  /* The strip is decoration in motion, so it takes smaller images than the frames. */
  const STRIP_SOFTNESS = 1.4;
  /* A place with fewer photos than this gets captions only, no title tile. */
  const PLACE_TILE_MIN = 3;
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
  /* Frames load at most 2x density, or 1x on a slow link. A 3x phone would fetch about 3 times the bytes for little visible gain. */
  const densityCut = Math.max(1, devicePixelRatio / (isSlowLink ? 1 : 2));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* Rolls in page order. Each holds its places, and each place its photos. */
  const rolls = [];
  /* Every photo in page order. The viewer walks this. */
  let order = [];
  let currentId = null;
  const frames = new Map();
  const preloaded = new Map();

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  /* Stored captions are mostly capitals, which the display face can't carry. Mixed case and names like HP5 are left alone. */
  function titleCase(text) {
    if (text !== text.toUpperCase() && text !== text.toLowerCase()) return text;
    return text.replace(/\\S+/g, (word) =>
      /\\d/.test(word) ? word.toUpperCase() : word.toLowerCase().replace(/(^|[(-])\\S/g, (ch) => ch.toUpperCase()));
  }
  const longestWord = (text) => Math.max(...text.split(/\\s+/).map((word) => word.length), 4);

  function setSources(img, id, cssWidth) {
    img.sizes = Math.ceil(cssWidth / densityCut) + 'px';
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
      maker: stock ? stock.maker + ' ISO ' + stock.iso : '',
      iso: stock ? stock.iso : (raw.match(/\\d+/) || [''])[0],
      tone: stock ? stock.tone : SPARE_TONES[spares % SPARE_TONES.length],
      rank: stock ? STOCKS.indexOf(stock) : STOCKS.length,
      number: rolls.length + 1,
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

  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

  function canister(roll) {
    const holder = el('span');
    holder.innerHTML = '<svg class="can" viewBox="0 0 100 150" aria-hidden="true"><use href="#can"/><text x="49" y="92"></text></svg>';
    const svg = holder.firstElementChild;
    svg.querySelector('text').textContent = roll.iso;
    return svg;
  }

  function buildRoll(roll) {
    const section = el('section', 'roll');
    section.id = 'roll-' + roll.number;
    section.dataset.tone = roll.tone;
    const head = el('div', 'roll-head');
    const title = el('h2', '', roll.name);
    title.style.setProperty('--len', Math.max(roll.name.length, 6));
    const info = el('div', 'roll-info');
    info.append(canister(roll), (roll.info = el('p')));
    head.append(title, info);
    roll.wall = el('div', 'wall');
    section.append(head, roll.wall);
    roll.section = section;
    middle.observe(section);

    const link = el('a');
    link.href = '#' + section.id;
    link.dataset.tone = roll.tone;
    link.setAttribute('aria-label', roll.name);
    link.title = roll.name;
    link.append(canister(roll));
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
    return frame;
  }

  function buildPlaceTile(place) {
    const tile = el('div', 'place');
    const box = el('div');
    const name = el('b', '', place.name);
    name.style.setProperty('--len', longestWord(place.name));
    box.append((place.label = el('span')), name);
    tile.append(box);
    return tile;
  }

  function placeTile(place) {
    place.tile = place.tile || buildPlaceTile(place);
    const years = [...new Set(place.items.map((item) => item.year).filter(Boolean))].sort();
    place.label.textContent = [plural(place.items.length, 'frame'), ...years].join(', ');
    return place.tile;
  }

  /* Inserts what is missing and leaves nodes in place. Reinserting one would drop its focus and replay its animation. */
  function fill(parent, nodes) {
    let next = parent.firstChild;
    nodes.forEach((node) => {
      if (node === next) next = next.nextSibling;
      else parent.insertBefore(node, next);
    });
  }

  function layOut() {
    fill(grid, rolls.map((roll) => {
      if (!roll.section) buildRoll(roll);
      const names = roll.places.map((place) => place.name).filter(Boolean);
      const count = roll.places.reduce((n, place) => n + place.items.length, 0);
      roll.info.textContent = [roll.maker, plural(count, 'frame')].filter(Boolean).join(', ') + '. ' + names.join(', ');
      fill(roll.wall, roll.places.flatMap((place) => {
        const tiles = place.items.map((item) => (frames.get(item.id) || { frame: buildFrame(item) }).frame);
        return place.name && place.items.length >= PLACE_TILE_MIN ? [placeTile(place), ...tiles] : tiles;
      }));
      return roll.section;
    }));
    fill(dockRolls, rolls.map((roll) => roll.link));
    const places = new Set(order.map((item) => item.place).filter(Boolean)).size;
    byId('${ID.tally}').textContent =
      [plural(order.length, 'frame'), plural(rolls.length, 'film stock'), plural(places, 'place')].join(', ') + '. One roll at a time.';
    shutter.disabled = sheetToggle.disabled = false;
  }

  /* Reads every width first, then writes, so the browser lays out once. */
  function loadFrames(items) {
    items
      .map((item) => [frames.get(item.id).img, item.id, frames.get(item.id).shot.getBoundingClientRect().width])
      .forEach(([img, id, width]) => setSources(img, id, width));
  }

  /* One landscape frame per place first, so the strip shows the range of the work. */
  function fillStrip() {
    const wide = order.filter((item) => item.ratio > 1);
    const pool = wide.length ? wide : order;
    const byPlace = new Map(shuffle(pool.slice()).map((item) => [item.place, item]));
    const probe = strip.appendChild(el('img'));
    const width = probe.getBoundingClientRect().width;
    const needed = Math.min(Math.ceil((innerWidth + STRIP_TRAVEL) / width) + 1, 16);
    const picks = [...new Set([...shuffle([...byPlace.values()]), ...shuffle(pool.slice())])].slice(0, needed);
    /* Few photos still make a strip long enough to cross the screen. */
    for (let i = 0; picks.length < needed; i++) picks.push(picks[i]);
    const imgs = picks.map((item) => {
      const img = el('img');
      img.alt = '';
      img.decoding = 'async';
      img.style.background = item.placeholder || '';
      return img;
    });
    strip.replaceChildren(...imgs);
    return new Promise((resolve) => {
      let left = 0;
      imgs.forEach((img, i) => {
        const { left: x, right } = img.getBoundingClientRect();
        if (right > 0 && x < innerWidth) {
          left++;
          img.fetchPriority = 'high';
          const settle = () => --left === 0 && resolve();
          img.addEventListener('load', settle, { once: true });
          img.addEventListener('error', settle, { once: true });
        }
        setSources(img, picks[i].id, width / STRIP_SOFTNESS);
      });
      if (!left) resolve();
      setTimeout(resolve, STRIP_TIMEOUT_MS);
    });
  }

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

  const lightTable = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => target.classList.toggle('lit', isIntersecting));
  }, { rootMargin: '-38% 0px -38% 0px' });

  /* ---- Loading ---- */

  function start() {
    const known = new Set();
    let failed = false;
    let stripSettled = null;
    return forEachImagePage(${JSON.stringify(GALLERY_FIRST_PAGE_PATH)}, (items) => {
      /* Pages can overlap when photos are added or deleted between requests. */
      const page = shuffle(items.filter((item) => !known.has(item.id) && known.add(item.id)));
      if (!page.length) return;
      addItems(page);
      layOut();
      page.forEach((item) => {
        const { frame } = frames.get(item.id);
        seen.observe(frame);
        middle.observe(frame);
        lightTable.observe(frame);
      });
      stripSettled = stripSettled || fillStrip();
      stripSettled.then(() => loadFrames(page));
      if (carousel.open) showDetails();
    }, () => { failed = true; }, undefined, FIRST_PAGE).then(() => {
      if (order.length) return;
      grid.append(el('p', 'message', failed ? "Photos didn't load. Refresh the page to try again." : 'No photos yet.'));
    });
  }

  /* ---- Viewer ---- */

  const indexOfCurrent = () => order.findIndex((item) => item.id === currentId);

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
    const index = indexOfCurrent();
    const item = order[index];
    const place = item.place || item.roll.name;
    cPlace.textContent = place;
    cPlace.style.setProperty('--len', Math.max(place.length, 8));
    cDetails.textContent = [item.filmStock ? item.roll.label : '', [titleCase(item.cameraBody || ''), item.year].filter(Boolean).join(', ')].filter(Boolean).join('\\n');
    cCounter.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(order.length).padStart(2, '0');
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
      const at = indexOfCurrent();
      const reach = isSlowLink ? [1] : [1, -1, 2];
      reach.forEach((step) => preload(order[(at + step + order.length * 2) % order.length]));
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
    show(order[(indexOfCurrent() + by + order.length) % order.length]);
    stage.style.transform = '';
    if (!calm.matches && cImg.animate) {
      cImg.animate(
        [{ transform: 'translateX(' + by * 12 + 'vw)', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' },
      );
    }
  }

  /* The frame and the viewer image share a name for one transition, so one grows out of the other. */
  function swapWithFrame(id, opening, update) {
    const { shot } = frames.get(id);
    const from = opening ? shot : cImg;
    const to = opening ? cImg : shot;
    morph(
      () => nameForMorph(from, 'photo'),
      () => {
        clearMorph();
        nameForMorph(to, 'photo');
        update();
      },
    );
  }

  function openViewer(item) {
    hideLoupe();
    show(item);
    document.documentElement.style.overflow = 'hidden';
    carousel.showModal();
  }

  function closeViewer() {
    const id = currentId;
    if (!carousel.open) return;
    const { frame } = frames.get(id);
    swapWithFrame(id, false, () => {
      carousel.close();
      const { top, bottom } = frame.getBoundingClientRect();
      if (top < 0 || bottom > innerHeight) frame.scrollIntoView({ block: 'center', behavior: 'instant' });
      frame.focus({ preventScroll: true });
    });
  }

  grid.addEventListener('click', (e) => {
    const frame = e.target.closest('.frame');
    if (!frame) return;
    const item = order.find((candidate) => candidate.id === frame.dataset.id);
    swapWithFrame(item.id, true, () => openViewer(item));
  });
  shutter.addEventListener('click', () => {
    openViewer(order[Math.floor(Math.random() * order.length)]);
    carousel.classList.add('flash');
    setTimeout(() => carousel.classList.remove('flash'), 500);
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
    /* Keep the same photo in view, since the page height changes a lot. */
    const anchor = order.map((item) => frames.get(item.id)).find(({ frame }) => frame.getBoundingClientRect().bottom > innerHeight / 3);
    const wasInHero = grid.getBoundingClientRect().top > innerHeight / 2;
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
      if (wasInHero) grid.scrollIntoView({ behavior: 'instant' });
      else if (anchor) anchor.frame.scrollIntoView({ block: 'center', behavior: 'instant' });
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
      setSources(loupeImg, loupeId, width);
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

  /* ---- Theme and contact ---- */

  initThemeToggle((apply) => {
    const root = document.documentElement;
    const box = byId('themeToggle').getBoundingClientRect();
    root.style.setProperty('--x', box.left + box.width / 2 + 'px');
    root.style.setProperty('--y', box.top + box.height / 2 + 'px');
    morph(() => root.classList.add('dark-switch'), apply);
  });

  byId('themeToggle').disabled = byId('${ID.copyEmail}').disabled = false;
  byId('${ID.copyEmail}').addEventListener('click', () => {
    navigator.clipboard.writeText(CONTACT_EMAIL).then(() => {
      copyLabel.textContent = 'Copied';
      setTimeout(() => { copyLabel.textContent = 'Copy email'; }, 1500);
    }).catch(() => { prompt('Copy email:', CONTACT_EMAIL); });
  });

  start();`);
}

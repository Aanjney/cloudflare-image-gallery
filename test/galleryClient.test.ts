import { Window } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildAdminHTML } from '../src/pages/admin';
import { buildGalleryHTML } from '../src/pages/gallery';
import { emitBrowserFetchHelper, emitBrowserPageWalker } from '../src/pages/shared/script';
import { emitThemeBootstrap } from '../src/pages/shared/theme';
import type { ListedPage } from '../src/pages/gallery/script';

type Photo = { id: string; filmStock?: string; location?: string; year?: string } & Record<
  string,
  unknown
>;

const photos = (prefix: string, n: number, fields: Partial<Photo> = {}): Photo[] =>
  Array.from({ length: n }, (_, i) => ({ id: prefix + i, width: 3, height: 2, ...fields }));

const list = (items: Photo[], cursor: string | null = null, listedAt = Date.now()) =>
  ({ items, cursor, listedAt }) as unknown as ListedPage;

const page = (items: Photo[], cursor: string | null = null) =>
  new Response(JSON.stringify({ items, cursor }), { status: 200 });

const SCREEN = { width: 1000, height: 800 };

/** Runs the real page in a DOM. Layout is faked: every element is on screen, 300px wide, or 100px in the contact sheet. */
function runGallery(
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
  opts: {
    firstPage?: ListedPage;
    writeText?: () => Promise<void>;
    prompt?: (...args: unknown[]) => void;
    devicePixelRatio?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
    serviceWorker?: object;
    /** The page comes from the service worker, which drops the image preloads. */
    saved?: boolean;
    /** What an earlier visit left in localStorage. */
    storage?: Record<string, string>;
    /** Runs view transition updates after a tick, as browsers do. Otherwise motion is off. */
    transitions?: boolean;
    motion?: boolean;
  } = {},
) {
  const window = new Window({ ...SCREEN, url: 'https://example.com/' });
  const { document } = window;
  const html = buildGalleryHTML('https://example.com/', opts.firstPage ?? null);
  const body = html.slice(html.indexOf('<body>') + 6, html.lastIndexOf('<script>'));
  document.head.innerHTML = '<meta name="theme-color">';
  document.body.innerHTML = opts.saved ? body.replace(/<link[^>]*>/g, '') : body;
  const proto = window.HTMLElement.prototype as unknown as { getBoundingClientRect: () => object };
  let boxWidth = 300;
  proto.getBoundingClientRect = () => {
    const width = document.body.classList.contains('sheet') ? 100 : boxWidth;
    return { left: 0, top: 0, right: width, bottom: 200, width, height: 200 };
  };
  if (opts.transitions) {
    Object.assign(document, {
      startViewTransition: (update: () => void) => {
        const done = Promise.resolve().then(update);
        return { ready: done, finished: done.then(() => {}) };
      },
    });
  }

  for (const [key, value] of Object.entries(opts.storage ?? {})) {
    window.localStorage.setItem(key, value);
  }

  const preloads: { decoded: () => void; srcset: string }[] = [];
  function FakeImage() {
    const img = document.createElement('img') as unknown as HTMLImageElement & {
      decoded: () => void;
    };
    img.decode = () => new Promise<void>((resolve) => (img.decoded = resolve));
    preloads.push(img);
    return img;
  }
  const onScreen: ((isIntersecting: boolean) => void)[] = [];
  class Observer {
    constructor(private callback: (entries: object[]) => void) {}
    observe(target: object) {
      onScreen.push((isIntersecting) => this.callback([{ target, isIntersecting }]));
    }
    unobserve() {}
    disconnect() {}
  }
  let film: { running: boolean; onfinish: () => void } | undefined;
  if (opts.motion) {
    Object.assign(window.HTMLElement.prototype, {
      animate(this: { id: string }) {
        const animation = {
          running: true,
          onfinish: () => {},
          play: () => (animation.running = true),
          pause: () => (animation.running = false),
          cancel: () => (animation.running = false),
          updatePlaybackRate: () => {},
        };
        if (this.id === 'strip') film = animation;
        return animation;
      },
    });
  }
  const fetchMock = vi.fn(fetchImpl);
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const scrollBy = vi.fn();
  const windowEvents: Record<string, () => void> = {};
  const globals = {
    window: {},
    addEventListener: (type: string, listener: () => void) => (windowEvents[type] = listener),
    scrollY: 0,
    scrollBy,
    requestAnimationFrame: (run: () => void) => setTimeout(run),
    document,
    localStorage: window.localStorage,
    fetch: fetchMock,
    Image: FakeImage,
    navigator: {
      clipboard: { writeText: opts.writeText ?? (() => Promise.resolve()) },
      connection: opts.connection,
      serviceWorker: opts.serviceWorker,
    },
    matchMedia: () => ({ matches: !(opts.transitions || opts.motion) }),
    IntersectionObserver: Observer,
    innerWidth: SCREEN.width,
    innerHeight: SCREEN.height,
    devicePixelRatio: opts.devicePixelRatio ?? 1,
    prompt: opts.prompt,
  };
  new Function(...Object.keys(globals), script)(...Object.values(globals));

  const $ = (selector: string) => document.querySelector(selector) as unknown as HTMLElement;
  const $$ = (selector: string) =>
    [...document.querySelectorAll(selector)] as unknown as HTMLElement[];
  const send = (target: unknown, type: string, props: object = {}) => {
    const event = Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), props);
    (target as { dispatchEvent: (e: unknown) => void }).dispatchEvent(event);
  };
  return {
    html,
    $,
    $$,
    fetchMock,
    scrollBy,
    preloads,
    /** Tells every observer that its elements came on screen. */
    showAll: () => onScreen.forEach((run) => run(true)),
    hideAll: () => onScreen.forEach((run) => run(false)),
    /** Resizes the window so that every element gets a new width. */
    resize: async (width: number) => {
      boxWidth = width;
      windowEvents.resize();
      await vi.advanceTimersByTimeAsync(200);
    },
    filmRuns: () => !!film?.running,
    /** Ends the current one-frame move of the film. */
    advanceFilm: () => film!.onfinish(),
    send,
    frameIds: () => $$('.frame').map((f) => f.dataset.id),
    gridImgs: () => $$('.frame img') as HTMLImageElement[],
    /** Runs what waits for the window's load event. */
    windowLoaded: () => windowEvents.load?.(),
    storage: window.localStorage,
    settleStrip: () => $$('#strip img').forEach((img) => send(img, 'load')),
    key: (key: string) => send(document, 'keydown', { key }),
    counter: () => $('#carouselCounter').textContent,
    viewer: () => $('#carousel') as HTMLDialogElement,
    viewerImg: () => $('#carouselImg') as HTMLImageElement,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
/** Long enough for the first paint and one task per roll. */
const settle = () => vi.advanceTimersByTimeAsync(20);
const noFetch = () => Promise.reject(new Error('unexpected request'));

describe('gallery loader', () => {
  it('shows the photos that came with the page without a request', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)) });
    await settle();
    expect(g.$$('.frame')).toHaveLength(3);
    expect(g.fetchMock).not.toHaveBeenCalled();
  });

  it('continues from the cursor that came with the page', async () => {
    const g = runGallery(async () => page(photos('b', 2)), {
      firstPage: list(photos('a', 3), 'c1'),
    });
    await settle();
    expect(g.fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/images?limit=200&cursor=c1']);
    expect(g.$$('.frame')).toHaveLength(5);
  });

  it('requests the list when the page came without photos', async () => {
    const g = runGallery(async () => page(photos('a', 2)));
    await settle();
    expect(g.fetchMock.mock.calls[0][0]).toBe('/api/images?limit=200');
    expect(g.$$('.frame')).toHaveLength(2);
  });

  it('renders the first page before later pages arrive', async () => {
    const g = runGallery(() => new Promise<Response>(() => {}), {
      firstPage: list(photos('a', 3), 'c1'),
    });
    await settle();
    expect(g.$$('.frame')).toHaveLength(3);
  });

  it('stops following a repeated cursor', async () => {
    const g = runGallery(async (url) =>
      url.includes('cursor=') ? page(photos('b', 2), 'c1') : page(photos('a', 3), 'c1'),
    );
    await vi.runAllTimersAsync();
    expect(g.$$('.frame')).toHaveLength(5);
    expect(g.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('renders one frame per photo id when pages overlap', async () => {
    const g = runGallery(async () => page([{ id: 'x1' }, { id: 'x2' }]), {
      firstPage: list([{ id: 'x0' }, { id: 'x1' }], 'c1'),
    });
    await vi.runAllTimersAsync();
    expect(g.frameIds().sort()).toEqual(['x0', 'x1', 'x2']);
  });

  const ERROR = "Photos didn't load. Refresh the page to try again.";

  it('retries a failing first page and then shows the error message', async () => {
    const g = runGallery(async () => new Response('down', { status: 503 }));
    await vi.runAllTimersAsync();
    expect(g.fetchMock).toHaveBeenCalledTimes(3);
    expect(g.$('.message').textContent).toBe(ERROR);
  });

  it('shows the error message for a non-ok first page instead of parsing it', async () => {
    const g = runGallery(async () => new Response('{"items":[{"id":"bogus"}]}', { status: 404 }));
    await vi.runAllTimersAsync();
    expect(g.$$('.frame')).toHaveLength(0);
    expect(g.$('.message').textContent).toBe(ERROR);
  });

  it('keeps shown photos and stays quiet when a later page fails', async () => {
    const g = runGallery(async () => new Response('down', { status: 503 }), {
      firstPage: list(photos('a', 3), 'c1'),
    });
    await vi.runAllTimersAsync();
    expect(g.$$('.frame')).toHaveLength(3);
    expect(g.$('.message')).toBeNull();
  });

  it('says so when there are no photos', async () => {
    const g = runGallery(noFetch, { firstPage: list([]) });
    await vi.runAllTimersAsync();
    expect(g.$('.message').textContent).toBe('No photos yet.');
  });

  it('times out a hung first page after 10 seconds per attempt', async () => {
    const g = runGallery(() => new Promise<Response>(() => {}));
    await vi.advanceTimersByTimeAsync(9_900);
    expect(g.fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(700);
    expect(g.fetchMock).toHaveBeenCalledTimes(2);
    expect(g.$('.message')).toBeNull();
    await vi.runAllTimersAsync();
    expect(g.fetchMock).toHaveBeenCalledTimes(3);
    expect(g.$('.message').textContent).toBe(ERROR);
  });

  it('keeps a caption that contains a closing script tag inside the data', async () => {
    const hostile = '</script><img src=x onerror=alert(1)>';
    const firstPage = list(photos('a', 1, { location: hostile }));
    expect(buildGalleryHTML('https://example.com/', firstPage)).not.toContain(hostile);
    const g = runGallery(noFetch, { firstPage });
    await settle();
    expect(g.$('.cap span').textContent?.toLowerCase()).toBe(hostile);
    expect(g.$$('.frame img')).toHaveLength(1);
  });
});

describe('rolls', () => {
  const titles = (g: ReturnType<typeof runGallery>) => g.$$('.roll h2').map((h) => h.textContent);
  const show = async (items: Photo[]) => {
    const g = runGallery(noFetch, { firstPage: list(items) });
    await settle();
    return g;
  };

  it('puts every spelling of a stock in one roll, in the fixed order', async () => {
    const g = await show([
      { id: '1', filmStock: 'KOSMO FOTO AGENT SHADOW 400' },
      { id: '2', filmStock: 'KOSMO FOTO SHADOW AGENT 400' },
      { id: '3', filmStock: 'kodak gold 200' },
      { id: '4', filmStock: 'KODAK COLORPLUS 200' },
    ]);
    expect(titles(g)).toEqual(['ColorPlus', 'Gold', 'Agent Shadow']);
    expect(g.$$('.roll')[2].querySelectorAll('.frame')).toHaveLength(2);
  });

  it('gives unknown stocks their own roll and colours, and photos without one a roll too', async () => {
    const g = await show([
      { id: '1', filmStock: 'ILFORD HP5' },
      { id: '2', filmStock: 'FUJI C200' },
      { id: '3' },
    ]);
    expect(titles(g).sort()).toEqual(['Fuji C200', 'Ilford HP5', 'Loose frames']);
    expect(new Set(g.$$('.roll').map((r) => r.dataset.tone)).size).toBe(3);
  });

  it('groups a roll by place, largest first', async () => {
    const g = await show([
      ...photos('d', 1, { location: 'DOHA' }),
      ...photos('u', 3, { location: 'SAR PASS' }),
    ]);
    const places = g.$$('.cap span:first-child').map((place) => place.textContent);
    expect(places).toEqual(['Sar Pass', 'Sar Pass', 'Sar Pass', 'Doha']);
  });

  it('adds a later page to the rolls already on the page', async () => {
    const g = runGallery(
      async () => page(photos('b', 2, { filmStock: 'KODAK GOLD 200', location: 'X' })),
      {
        firstPage: list(photos('a', 2, { filmStock: 'KODAK GOLD 200', location: 'X' }), 'c1'),
      },
    );
    await settle();
    expect(titles(g)).toEqual(['Gold']);
    expect(g.$$('.frame')).toHaveLength(4);
  });

  it('leaves shown frames attached when a later page adds to their roll', async () => {
    let releasePage2: (r: Response) => void = () => {};
    const g = runGallery(() => new Promise<Response>((r) => (releasePage2 = r)), {
      firstPage: list(photos('a', 3, { filmStock: 'KODAK GOLD 200', location: 'X' }), 'c1'),
    });
    await settle();
    const shown = [...g.$$('.frame'), ...g.$$('.roll')];
    const removed = shown.map((node) =>
      vi.spyOn(node.parentNode as ParentNode & Node, 'insertBefore'),
    );
    releasePage2(
      page([
        ...photos('b', 5, { filmStock: 'KODAK GOLD 200', location: 'Y' }),
        ...photos('c', 1, { filmStock: 'KODAK GOLD 200', location: 'X' }),
        ...photos('d', 1, { filmStock: 'KODAK COLORPLUS 200' }),
      ]),
    );
    await settle();
    const inserted = new Set(removed.flatMap((spy) => spy.mock.calls.map(([node]) => node)));
    expect(shown.filter((node) => inserted.has(node))).toEqual([]);
    expect(titles(g)).toEqual(['ColorPlus', 'Gold']);
    expect(g.frameIds().slice(4, 5)).toEqual(['c0']);
  });

  it('gives a photo without stored dimensions a default shape instead of zero height', async () => {
    const g = await show([{ id: 'x' }]);
    expect(g.$('.frame').style.getPropertyValue('--ar')).toBe('1.5000');
  });
});

describe('image loading', () => {
  it('loads the film strip first and the frames once it has settled', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 6)) });
    await settle();
    const strip = g.$$('#strip img') as HTMLImageElement[];
    expect(strip.every((img) => img.src.includes('/img/'))).toBe(true);
    expect(g.gridImgs().some((img) => img.getAttribute('src'))).toBe(false);

    g.settleStrip();
    await settle();
    expect(g.gridImgs().every((img) => img.src.includes('/img/'))).toBe(true);
  });

  it('shows the photos the page preloads, at the size it preloads, where the strip starts', async () => {
    const firstPage = list(photos('a', 12));
    const g = runGallery(noFetch, { firstPage });
    const links = [...g.html.matchAll(/<link rel="preload" as="image"[^>]*>/g)].map(([tag]) => ({
      srcset: tag.match(/imagesrcset="([^"]+)"/)![1].replaceAll('&amp;', '&'),
      sizes: tag.match(/imagesizes="([^"]+)"/)![1],
    }));
    expect(links).toHaveLength(4);
    await settle();
    const strip = (g.$$('#strip img') as HTMLImageElement[]).slice(2, 6);
    expect(strip.map(({ srcset, sizes }) => ({ srcset, sizes }))).toEqual(
      links.slice(0, strip.length),
    );
  });

  it('starts the full photo when a frame is pressed, and drops it when the press becomes a scroll', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)) });
    await settle();
    const press = { isPrimary: true, pointerType: 'touch' };
    g.send(g.$('.frame'), 'pointerdown', press);
    expect(g.preloads).toHaveLength(1);
    expect(g.preloads[0].srcset).toContain('/img/');

    g.send(g.$('.frame'), 'pointercancel');
    expect(g.preloads[0].srcset).toBe('');
    g.send(g.$('.frame'), 'pointerdown', press);
    expect(g.preloads).toHaveLength(2);
  });

  it('stops holding back the frames when a strip image stalls', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)) });
    await vi.advanceTimersByTimeAsync(2600);
    expect(g.gridImgs().every((img) => img.src.includes('/img/'))).toBe(true);
  });

  const frameSizes = async (opts: Parameters<typeof runGallery>[1]) => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 1)), ...opts });
    await vi.advanceTimersByTimeAsync(2600);
    return g.gridImgs()[0].sizes;
  };

  it('describes the measured width, capped at 2x density, 1.75x on very dense phones, or 1x on a slow link', async () => {
    expect(await frameSizes({ devicePixelRatio: 1 })).toBe('300px');
    expect(await frameSizes({ devicePixelRatio: 2 })).toBe('300px');
    expect(await frameSizes({ devicePixelRatio: 3 })).toBe('175px');
    expect(await frameSizes({ devicePixelRatio: 3, connection: { saveData: true } })).toBe('100px');
    expect(await frameSizes({ devicePixelRatio: 2, connection: { effectiveType: '2g' } })).toBe(
      '150px',
    );
  });
});

describe('viewer', () => {
  it('counts photos from later pages and wraps past the end', async () => {
    let releasePage2: (r: Response) => void = () => {};
    const g = runGallery(() => new Promise<Response>((r) => (releasePage2 = r)), {
      firstPage: list(photos('a', 3), 'c1'),
    });
    await settle();
    g.$$('.frame')[2].click();
    expect(g.viewer().open).toBe(true);
    expect(g.counter()).toBe('03 / 03');

    releasePage2(page(photos('b', 2)));
    await settle();
    expect(g.counter()).toBe('03 / 05');
    for (const expected of ['04 / 05', '05 / 05', '01 / 05']) {
      g.key('ArrowRight');
      expect(g.counter()).toBe(expected);
    }
    g.key('ArrowLeft');
    expect(g.counter()).toBe('05 / 05');
  });

  const openFirstLoadedFrame = async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 6)) });
    await vi.runAllTimersAsync();
    const gridImg = g.gridImgs()[0];
    Object.defineProperties(gridImg, {
      complete: { value: true },
      naturalWidth: { value: 1200 },
      currentSrc: { value: gridImg.src },
    });
    g.$('.frame').click();
    return { g, gridImg };
  };

  it('shows the loaded grid image with a busy cue until the full image decodes', async () => {
    const { g, gridImg } = await openFirstLoadedFrame();
    expect(g.viewerImg().src).toBe(gridImg.currentSrc);
    expect(g.viewer().getAttribute('aria-busy')).toBe('true');

    g.preloads[0].decoded();
    await settle();
    expect(g.viewerImg().srcset).toBe(g.preloads[0].srcset);
    expect(g.viewer().getAttribute('aria-busy')).toBeNull();
  });

  it('ignores a decode that finishes after moving on', async () => {
    const { g } = await openFirstLoadedFrame();
    g.key('ArrowRight');
    g.preloads[0].decoded();
    await settle();
    expect(g.viewer().getAttribute('aria-busy')).toBe('true');
  });

  it('preloads neighbours only after the current photo has loaded', async () => {
    const { g } = await openFirstLoadedFrame();
    expect(g.preloads).toHaveLength(1);
    g.preloads[0].decoded();
    await settle();
    expect(g.preloads).toHaveLength(4);
  });

  it('closes on Escape and gives focus back to the photo shown last', async () => {
    const { g } = await openFirstLoadedFrame();
    g.key('ArrowRight');
    const focus = vi.spyOn(g.$$('.frame')[1], 'focus');
    g.send(g.viewer(), 'cancel');
    expect(g.viewer().open).toBe(false);
    expect(focus).toHaveBeenCalled();
  });

  it('moves on after a long swipe, stays on a short one, and ignores a pinch', async () => {
    const { g } = await openFirstLoadedFrame();
    const at = (x: number) => ({ clientX: x, clientY: 0 });
    const swipe = (to: number, fingers = 1) => {
      g.send(g.viewer(), 'touchstart', { touches: Array(fingers).fill(at(300)) });
      g.send(g.viewer(), 'touchmove', { changedTouches: [at(to)] });
      g.send(g.viewer(), 'touchend', { changedTouches: [at(to)] });
    };
    swipe(280);
    swipe(100, 2);
    expect(g.counter()).toBe('01 / 06');
    swipe(100);
    expect(g.counter()).toBe('02 / 06');
    expect(g.$('#carouselStage').style.transform).toBe('');
  });

  it('flips through one roll from its button, and gives focus back to it', async () => {
    const g = runGallery(noFetch, {
      firstPage: list([
        ...photos('c', 2, { filmStock: 'KODAK COLORPLUS 200' }),
        ...photos('g', 3, { filmStock: 'KODAK GOLD 200' }),
      ]),
    });
    await settle();
    const button = g.$$('.roll-open')[1];
    expect(button.getAttribute('aria-label')).toBe('Flip through Gold');
    button.click();
    expect(g.counter()).toBe('01 / 03');
    g.key('ArrowLeft');
    expect(g.counter()).toBe('03 / 03');

    const focus = vi.spyOn(button, 'focus');
    g.send(g.viewer(), 'cancel');
    expect(focus).toHaveBeenCalled();
    g.$('.frame').click();
    expect(g.counter()).toBe('01 / 05');
  });
});

describe('film roll photos', () => {
  it('shows the real roll where there is a photo of it, and an unlabelled one elsewhere', async () => {
    const g = runGallery(noFetch, {
      firstPage: list([
        { id: 'a1', filmStock: 'KODAK GOLD 200' },
        { id: 'b1', filmStock: 'SOME OTHER 100' },
      ]),
    });
    await settle();
    const srcs = (selector: string) => g.$$(selector).map((img) => img.getAttribute('src'));
    const expected = ['/objects/kodak-gold-v1.webp', '/objects/unlabelled-v1.webp'];
    expect(srcs('.roll-head img')).toEqual(expected);
    expect(srcs('#dockRolls img')).toEqual(expected);
  });
});

describe('film strip', () => {
  const stripIds = (g: ReturnType<typeof runGallery>) =>
    g.$$('#strip img').map((img) => img.dataset.id);

  it('runs every photo through before repeating one', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 12)), motion: true });
    await settle();
    g.showAll();
    const shown = stripIds(g);
    const frames = shown.length;
    for (let i = frames; i < 12; i++) {
      g.advanceFilm();
      shown.push(stripIds(g)[0]);
    }
    expect(new Set(shown).size).toBe(12);
    expect(stripIds(g)).toHaveLength(frames);
  });

  it('stops for the canister button, and starts again', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)), motion: true });
    await settle();
    g.showAll();
    expect(g.filmRuns()).toBe(true);
    g.$('#cartridge').click();
    expect(g.filmRuns()).toBe(false);
    expect(g.$('#cartridge').getAttribute('aria-label')).toBe('Play the film');
    g.$('#cartridge').click();
    expect(g.filmRuns()).toBe(true);
  });

  it('stops while the viewer covers it', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)), motion: true });
    await settle();
    g.showAll();
    g.$('.frame').click();
    expect(g.filmRuns()).toBe(false);
    g.send(g.viewer(), 'cancel');
    expect(g.filmRuns()).toBe(true);
  });

  it('stops off screen', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)), motion: true });
    await settle();
    g.showAll();
    g.hideAll();
    expect(g.filmRuns()).toBe(false);
  });

  it('measures the frames again when only the window height changes', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)), motion: true });
    await settle();
    g.showAll();
    const step = () => g.$('#strip').style.getPropertyValue('--step');
    expect(step()).toBe('308px');
    await g.resize(454);
    expect(step()).toBe('462px');
    expect(g.filmRuns()).toBe(true);
  });

  it('waits for the button on a slow connection', async () => {
    const connection = { saveData: true };
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)), motion: true, connection });
    await settle();
    g.showAll();
    expect(g.filmRuns()).toBe(false);
  });

  it('waits for the button when the system asks for less motion', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)) });
    await settle();
    g.showAll();
    expect(g.filmRuns()).toBe(false);
    expect(g.$('#cartridge').getAttribute('aria-label')).toBe('Play the film');
  });
});

describe('camera', () => {
  const camera = async (opts: { motion?: boolean } = {}) => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 40)), ...opts });
    await settle();
    g.showAll();
    const press = async () => {
      g.$('#shutter').click();
      await vi.advanceTimersByTimeAsync(450);
    };
    return { g, press, left: () => g.$('#shotsLeft').textContent };
  };

  it('prints one photo a press, onto the few already there', async () => {
    const { g, press, left } = await camera();
    expect(g.$$('.print')).toHaveLength(4);
    await press();
    expect(g.$$('.print')).toHaveLength(5);
    expect(left()).toBe('35');
    expect(g.$('#printed').textContent).toMatch(/^Printed /);
  });

  it('ignores presses while the shutter is moving', async () => {
    const { g, left } = await camera();
    for (let i = 0; i < 5; i++) g.$('#shutter').click();
    await vi.advanceTimersByTimeAsync(450);
    expect(left()).toBe('35');
  });

  it('opens a print in the viewer', async () => {
    const { g } = await camera();
    g.$('.print').click();
    expect(g.viewer().open).toBe(true);
  });

  it('rewinds after 36 pictures and keeps the table from filling up', async () => {
    const { g, press, left } = await camera({ motion: true });
    for (let i = 0; i < 36; i++) await press();
    expect(left()).toBe('00');
    expect(g.$$('.print')).toHaveLength(14);
    g.$('#shutter').click();
    await vi.advanceTimersByTimeAsync(36 * 45);
    expect(left()).toBe('36');
    await press();
    expect(left()).toBe('35');
  });
});

describe('a page saved from an earlier visit', () => {
  const HOUR = 3_600_000;
  const old = (items: Photo[]) => list(items, null, Date.now() - HOUR);
  /** The page asks for the list once the strip has its images. */
  const stripIn = async (g: ReturnType<typeof runGallery>) => {
    await settle();
    g.settleStrip();
    await settle();
  };
  const gold = { filmStock: 'Kodak Gold 200' };

  it('shows its photos at once, then matches the current list', async () => {
    let answer!: (response: Response) => void;
    const g = runGallery(() => new Promise<Response>((resolve) => (answer = resolve)), {
      firstPage: old([...photos('a', 3), ...photos('g', 1, gold)]),
    });
    await settle();
    expect(g.frameIds().sort()).toEqual(['a0', 'a1', 'a2', 'g0']);
    expect(g.fetchMock).not.toHaveBeenCalled();
    await stripIn(g);
    expect(g.fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/images?limit=200']);

    answer(page([...photos('a', 2), { id: 'new' }]));
    await vi.runOnlyPendingTimersAsync();
    expect(g.frameIds().sort()).toEqual(['a0', 'a1', 'new']);
    expect(g.$$('.roll')).toHaveLength(1);
    expect(g.$$('#dockRolls a')).toHaveLength(1);
    const onStrip = g.$$('#strip img').map((img) => img.dataset.id);
    expect(onStrip).not.toContain('a2');
    expect(onStrip).not.toContain('g0');
  });

  it('moves a photo whose details changed', async () => {
    const [a0, a1] = photos('a', 2);
    const g = runGallery(async () => page([a0, { ...a1, ...gold }]), { firstPage: old([a0, a1]) });
    await stripIn(g);
    await vi.advanceTimersByTimeAsync(100);
    expect(g.$$('.frame')).toHaveLength(2);
    expect(g.$$('.roll h2').map((h) => h.textContent)).toContain('Gold');
  });

  it('waits for an open viewer before it removes a photo', async () => {
    let answer!: (response: Response) => void;
    const g = runGallery(() => new Promise<Response>((resolve) => (answer = resolve)), {
      firstPage: old(photos('a', 3)),
    });
    await stripIn(g);
    g.$('.frame').click();
    answer(page(photos('a', 1)));
    await vi.advanceTimersByTimeAsync(100);
    expect(g.$$('.frame')).toHaveLength(3);
    g.viewer().open = false;
    g.send(g.viewer(), 'close');
    await vi.advanceTimersByTimeAsync(100);
    expect(g.frameIds()).toEqual(['a0']);
  });

  it('says so when every photo is gone', async () => {
    const g = runGallery(async () => page([]), { firstPage: old(photos('a', 2)) });
    await stripIn(g);
    await vi.advanceTimersByTimeAsync(100);
    expect(g.$$('.frame, #strip img')).toHaveLength(0);
    expect(g.$('.message').textContent).toBe('No photos yet.');
    const controls = g.$$('#shutter, #sheetToggle, .cartridge') as HTMLButtonElement[];
    expect(controls.map((button) => button.disabled)).toEqual([true, true, true]);
  });

  it('refills the strip when every photo was replaced', async () => {
    const g = runGallery(async () => page(photos('b', 3)), { firstPage: old(photos('a', 3)) });
    await stripIn(g);
    await vi.advanceTimersByTimeAsync(100);
    expect(g.frameIds().sort()).toEqual(['b0', 'b1', 'b2']);
    const onStrip = g.$$('#strip img').map((img) => img.dataset.id);
    expect(onStrip.length).toBeGreaterThan(2);
    expect(onStrip.filter((id) => !id?.startsWith('b'))).toEqual([]);
  });

  it('opens and flips through photos before every roll is laid out', async () => {
    const g = runGallery(noFetch, {
      firstPage: list([...photos('a', 1, { width: 100, height: 200 }), ...photos('g', 1, gold)]),
    });
    while (!g.$('.frame')) {
      vi.advanceTimersToNextTimer();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    }
    g.$('.frame').click();
    g.send(g.viewer(), 'keydown', { key: 'ArrowLeft' });
    expect(g.viewer().open).toBe(true);
    expect(g.$$('.roll')).toHaveLength(1);
    expect(g.viewer().style.getPropertyValue('--ar')).toBe('0.5000');
    expect(g.$('#carouselCounter').textContent).toBe('02 / 02');
  });

  it('keeps its photos without a connection', async () => {
    const g = runGallery(noFetch, { firstPage: old(photos('a', 3)) });
    await vi.runOnlyPendingTimersAsync();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(g.$$('.frame')).toHaveLength(3);
    expect(g.$('.message')).toBeNull();
  });

  it('starts the strip with the photos it showed last', async () => {
    const firstPage = old(photos('a', 12));
    const g = runGallery(noFetch, {
      firstPage,
      saved: true,
      storage: { strip: '["a7","gone","a3"]' },
    });
    await settle();
    expect(
      g
        .$$('#strip img')
        .map((img) => img.dataset.id)
        .slice(2, 4),
    ).toEqual(['a7', 'a3']);
    g.send(g.$$('#strip img')[3], 'load');
    expect(JSON.parse(g.storage.getItem('strip')!).slice(0, 2)).toEqual(['a3', 'a7']);
  });
});

describe('service worker', () => {
  const visit = async (connection?: { saveData?: boolean; effectiveType?: string }) => {
    const register = vi.fn(async () => {});
    const g = runGallery(noFetch, {
      firstPage: list(photos('a', 1)),
      connection,
      serviceWorker: { register },
    });
    g.windowLoaded();
    await vi.advanceTimersByTimeAsync(5000);
    return register;
  };

  it('is registered after the page has loaded, but not when data is scarce', async () => {
    expect(await visit()).toHaveBeenCalledWith('/sw.js');
    expect(await visit({ saveData: true })).not.toHaveBeenCalled();
    expect(await visit({ effectiveType: '2g' })).not.toHaveBeenCalled();
  });
});

describe('contact sheet', () => {
  it('toggles the layout and its pressed state', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)) });
    await settle();
    const toggle = g.$('#sheetToggle');
    toggle.click();
    expect(g.$('body').classList.contains('sheet')).toBe(true);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    toggle.click();
    expect(g.$('body').classList.contains('sheet')).toBe(false);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps the footer where it was on screen, since the page above it changes height', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)) });
    await settle();
    const sheet = () => g.$('body').classList.contains('sheet');
    g.$('#gallery').getBoundingClientRect = () => ({ top: -9000 }) as DOMRect;
    g.$('.end').getBoundingClientRect = () => ({ top: sheet() ? -1900 : 100 }) as DOMRect;
    g.$('#sheetToggle').click();
    expect(g.scrollBy).toHaveBeenCalledWith({ top: -2000, behavior: 'instant' });
  });
});

describe('focus ring', () => {
  it('stays hidden after a tap or click and returns with the Tab key', async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)) });
    await settle();
    const root = g.$('html');
    g.send(g.$('.frame'), 'pointerdown');
    expect(root.classList.contains('by-pointer')).toBe(true);
    g.send(g.$('body'), 'keydown', { key: 'ArrowRight' });
    expect(root.classList.contains('by-pointer')).toBe(true);
    g.send(g.$('body'), 'keydown', { key: 'Tab' });
    expect(root.classList.contains('by-pointer')).toBe(false);
  });
});

describe('with view transitions', () => {
  const open = async () => {
    const g = runGallery(noFetch, { firstPage: list(photos('a', 3)), transitions: true });
    await vi.advanceTimersByTimeAsync(2500);
    return g;
  };
  const names = (g: ReturnType<typeof runGallery>) =>
    [...g.$$('.shot'), g.viewerImg()].map((n) => n.style.viewTransitionName).filter(Boolean);

  it('sizes the photos for the large layout after leaving the contact sheet', async () => {
    const g = await open();
    g.$('#sheetToggle').click();
    await settle();
    g.$('#sheetToggle').click();
    await settle();
    expect(g.gridImgs().map((img) => img.sizes)).toEqual(['300px', '300px', '300px']);
  });

  it('opens, closes and leaves no transition names behind', async () => {
    const g = await open();
    g.$('.frame').click();
    expect(names(g)).toEqual(['photo']);
    await settle();
    expect(g.viewer().open).toBe(true);
    expect(names(g)).toEqual([]);
    g.send(g.viewer(), 'cancel');
    await settle();
    expect(g.viewer().open).toBe(false);
    expect(names(g)).toEqual([]);
  });

  it('keeps the names of a transition that starts while another one ends', async () => {
    const g = await open();
    g.$$('.frame')[0].click();
    await Promise.resolve();
    g.$$('.frame')[1].click();
    expect(names(g)).toEqual(['photo']);
    await Promise.resolve();
    expect(names(g)).toEqual(['photo']);
    await settle();
    expect(names(g)).toEqual([]);
  });
});

describe('contact email copy', () => {
  it('offers the address in a prompt when the clipboard write fails', async () => {
    const prompt = vi.fn();
    const g = runGallery(noFetch, {
      firstPage: list([]),
      writeText: () => Promise.reject(new Error('NotAllowedError')),
      prompt,
    });
    g.$('#copyEmail').click();
    await settle();
    expect(prompt).toHaveBeenCalledWith('Copy email:', 'aanjneygupta43@gmail.com');
  });
});

describe('page walker', () => {
  const load = (fetchImpl: (url: string, init?: RequestInit) => Promise<Response>) =>
    new Function(
      'fetch',
      `${emitBrowserFetchHelper()}\n${emitBrowserPageWalker()}\nreturn forEachImagePage;`,
    )(fetchImpl);

  it('passes init to every page request', async () => {
    const fetchImpl = vi.fn(async (url: string, _init?: RequestInit) =>
      url.includes('cursor=') ? page(photos('b', 1)) : page(photos('a', 1), 'c1'),
    );
    await load(fetchImpl)('/api/images?limit=1', () => {}, undefined, { cache: 'no-store' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    for (const call of fetchImpl.mock.calls) {
      expect(call[1]?.cache).toBe('no-store');
    }
  });

  it('reports a non-ok final response as an error', async () => {
    const onPage = vi.fn();
    const onError = vi.fn();
    await load(async () => new Response('{"items":[{"id":"a"}]}', { status: 403 }))(
      '/api/images?limit=1',
      onPage,
      onError,
    );
    expect(onPage).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

class FakeEl {
  attrs: Record<string, string> = {};
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  getAttribute(k: string) {
    return this.attrs[k] ?? null;
  }
}

describe('theme bootstrap', () => {
  const colors = { dark: '#000', light: '#fff' };
  const run = (opts: {
    stored?: string | null;
    prefersLight?: boolean;
    storageThrows?: boolean;
    initial?: 'dark' | 'light';
  }) => {
    const initial = opts.initial ?? 'dark';
    const html = new FakeEl();
    html.setAttribute('data-theme', initial);
    const meta = new FakeEl();
    meta.setAttribute('content', colors[initial]);
    const script = emitThemeBootstrap(colors)
      .replace(/^<script>/, '')
      .replace(/<\/script>$/, '');
    new Function('document', 'localStorage', 'window', script)(
      { documentElement: html, querySelector: () => meta },
      {
        getItem: () => {
          if (opts.storageThrows) throw new Error('SecurityError');
          return opts.stored ?? null;
        },
      },
      {
        matchMedia: (q: string) => ({
          matches: q === '(prefers-color-scheme: light)' && !!opts.prefersLight,
        }),
      },
    );
    return { theme: html.getAttribute('data-theme'), themeColor: meta.getAttribute('content') };
  };

  it('follows a light system preference when nothing is stored', () => {
    expect(run({ prefersLight: true })).toEqual({ theme: 'light', themeColor: '#fff' });
  });

  it('follows a dark system preference when nothing is stored', () => {
    expect(run({ prefersLight: false, initial: 'light' })).toEqual({
      theme: 'dark',
      themeColor: '#000',
    });
  });

  it('lets a stored choice win over the system preference', () => {
    expect(run({ stored: 'dark', prefersLight: true, initial: 'light' })).toEqual({
      theme: 'dark',
      themeColor: '#000',
    });
    expect(run({ stored: 'light', prefersLight: false })).toEqual({
      theme: 'light',
      themeColor: '#fff',
    });
  });

  it('falls back to the system preference when storage is blocked', () => {
    expect(run({ storageThrows: true, prefersLight: true }).theme).toBe('light');
  });

  it.each([
    ['gallery', buildGalleryHTML('https://example.com/')],
    ['admin', buildAdminHTML('/_admin')],
  ])('%s page sets the theme in the head before any stylesheet', (_name, html) => {
    const bootstrap = html.indexOf("localStorage.getItem('theme')");
    expect(bootstrap).toBeGreaterThan(html.indexOf('name="theme-color"'));
    expect(bootstrap).toBeLessThan(html.indexOf('<style'));
    expect(bootstrap).toBeLessThan(html.indexOf('</head>'));
  });
});

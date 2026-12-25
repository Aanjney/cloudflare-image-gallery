import { describe, expect, it, vi } from 'vitest';
import { serviceWorkerScript } from '../src/pages/gallery/serviceWorker';
import { FakeCache, indexWorld } from './support/fakes';

const ORIGIN = 'https://gallery.test';
const PAGE = '<html>const FIRST_PAGE = {};</html>\n';

type FetchEvent = { answer?: Promise<Response>; work: Promise<unknown>[] };

/** Runs the real script against fake caches and network. */
function runWorker(network: () => Promise<Response>, { on = true, saveData = false } = {}) {
  const stores = new Map<string, FakeCache>();
  const listeners: Record<string, (event: object) => void> = {};
  const fetchMock = vi.fn((_request: RequestInfo, _init?: RequestInit) => network());
  const unregister = vi.fn(async () => true);
  const globals = {
    self: {
      addEventListener: (type: string, run: (event: object) => void) => (listeners[type] = run),
      skipWaiting() {},
      registration: { unregister },
    },
    caches: {
      open: async (name: string) => stores.get(name) ?? stores.set(name, new FakeCache()).get(name),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
    fetch: fetchMock,
    navigator: { connection: { saveData } },
    location: { origin: ORIGIN },
    setTimeout: (run: () => void) => void run(),
  };
  new Function(...Object.keys(globals), serviceWorkerScript(on))(...Object.values(globals));

  const dispatch = async (type: string, props: object = {}) => {
    const event: FetchEvent = { work: [] };
    listeners[type]?.({
      ...props,
      waitUntil: (promise: Promise<unknown>) => void event.work.push(promise),
      respondWith: (promise: Promise<Response>) => (event.answer = promise),
    });
    const answer = await event.answer?.catch(() => 'network error');
    await Promise.all(event.work);
    return answer as Response | 'network error' | undefined;
  };
  const visit = (path: string, props: object = {}) =>
    dispatch('fetch', {
      request: { url: ORIGIN + path, mode: 'navigate', method: 'GET', ...props },
    });
  return { stores, fetchMock, unregister, dispatch, visit };
}

const html = (body: string, init?: ResponseInit) => async () => new Response(body, init);
const textOf = (answer: unknown) => (answer as Response).text();

describe('service worker', () => {
  it('answers the next visit with the saved page, and saves the current one for the visit after', async () => {
    let body = PAGE;
    const w = runWorker(async () => new Response(body));
    await w.dispatch('install');
    body = PAGE.replace('{}', '{"n":2}');
    expect(await textOf(await w.visit('/'))).toBe(PAGE);
    expect(await textOf(await w.visit('/'))).toBe(body);
  });

  it('keeps the security headers of the page', async () => {
    const w = runWorker(html(PAGE, { headers: { 'X-Content-Type-Options': 'nosniff' } }));
    await w.dispatch('install');
    const answer = (await w.visit('/')) as Response;
    expect(answer.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('opens the saved page without a connection', async () => {
    let online = true;
    const w = runWorker(() =>
      online ? Promise.resolve(new Response(PAGE)) : Promise.reject(new Error('offline')),
    );
    await w.dispatch('install');
    online = false;
    expect(await textOf(await w.visit('/'))).toBe(PAGE);
  });

  it.each([
    ['an error', html(PAGE, { status: 503 })],
    ['a page that was cut off', html('<html>const FIRST')],
    ['a page without photos', html('<html>const FIRST_PAGE = null;</html>')],
  ])('does not save %s', async (_name, network) => {
    const w = runWorker(network);
    await w.dispatch('install');
    expect([...w.stores.values()].flatMap((cache) => [...cache.store])).toEqual([]);
  });

  it('leaves every other request alone', async () => {
    const w = runWorker(html(PAGE));
    await w.dispatch('install');
    w.fetchMock.mockClear();
    for (const [path, props] of [
      ['/_admin/', {}],
      ['/secret-path/', {}],
      ['/?x=1', {}],
      ['/api/images?limit=200', { mode: 'cors' }],
      ['/img/a?w=240', { mode: 'no-cors' }],
      ['/', { method: 'POST' }],
      ['/', { mode: 'cors' }],
    ] as const) {
      expect(await w.visit(path, props)).toBeUndefined();
    }
    expect(w.fetchMock).not.toHaveBeenCalled();
  });

  it('stands aside when the visitor saves data', async () => {
    const w = runWorker(html(PAGE), { saveData: true });
    await w.dispatch('install');
    expect(await w.visit('/')).toBeUndefined();
  });

  it('removes itself and its cache when it is switched off', async () => {
    const w = runWorker(html(PAGE), { on: false });
    w.stores.set('gallery-page-v1', new FakeCache());
    await w.dispatch('activate');
    expect(w.stores.size).toBe(0);
    expect(w.unregister).toHaveBeenCalledOnce();
    expect(await w.visit('/')).toBeUndefined();
  });

  it('is served uncached and does not name the admin path', async () => {
    const response = await indexWorld().run('/sw.js');
    expect(response.headers.get('Content-Type')).toContain('text/javascript');
    expect(response.headers.get('Cache-Control')).toBe('no-cache');
    expect(await response.text()).not.toMatch(/admin/i);
  });
});

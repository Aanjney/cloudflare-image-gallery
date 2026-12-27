import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { FakeCache, indexWorld } from './support/fakes';

const RESIZED = { 'Content-Type': 'image/avif', 'cf-resized': 'internal=ok/h q=0 n=1+1' };
const TILE = '/img/p1?w=480&q=78&fmt=auto';

describe('resized images stored in R2', () => {
  let cache: FakeCache;
  let resize: Mock<(...args: any[]) => Promise<Response>>;
  let world: ReturnType<typeof indexWorld>;

  beforeEach(async () => {
    cache = new FakeCache();
    resize = vi.fn(async () => new Response('small', { headers: RESIZED }));
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', resize);
    world = indexWorld();
    await world.seed('p1');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const get = async (path: string, headers: Record<string, string> = {}) => {
    const response = await world.run(path, { headers: { Accept: 'image/avif', ...headers } });
    const body = await response.text();
    await world.flush();
    return { response, body };
  };
  const storedKeys = () => [...world.r2.keys()].filter((key) => !key.startsWith('images/'));

  it('serves a later edge miss from R2 without another resize', async () => {
    const first = await get(TILE);
    cache.store.clear();
    const second = await get(TILE);

    expect(resize).toHaveBeenCalledTimes(1);
    expect(second.body).toBe('small');
    for (const name of ['Content-Type', 'Cache-Control', 'ETag', 'Vary']) {
      expect(second.response.headers.get(name), name).toBe(first.response.headers.get(name));
    }
    expect(cache.store.size).toBe(1);
  });

  it('keeps serving stored images while the index is down', async () => {
    await get(TILE);
    cache.store.clear();
    world.setHook(() => new Response('down', { status: 500 }));

    expect((await get(TILE)).response.status).toBe(200);
  });

  it('revalidates a stored image with a 304', async () => {
    const etag = (await get(TILE)).response.headers.get('ETag')!;
    cache.store.clear();

    expect((await get(TILE, { 'If-None-Match': etag })).response.status).toBe(304);
  });

  it('resizes again when the stored copy cannot be read', async () => {
    await get(TILE);
    cache.store.clear();
    world.holdNextR2Get(Promise.reject(new Error('R2 down')));

    expect((await get(TILE)).body).toBe('small');
    expect(resize).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['internal=ok/h q=0 n=1+1', 1],
    ['internal=ram/- q=0 n=0+84', 1],
    ['err=9402', 0],
    ['internal=ok/h err=9402', 0],
  ])('with cf-resized "%s" stores %i copies', async (cfResized, copies) => {
    resize.mockImplementation(
      async () =>
        new Response('small', {
          headers: { 'Content-Type': 'image/avif', 'cf-resized': cfResized },
        }),
    );
    await get(TILE);

    expect(storedKeys()).toHaveLength(copies);
  });

  it('does not store an original that the resizer passed through', async () => {
    resize.mockImplementation(
      async () => new Response('huge original', { headers: { 'Content-Type': 'image/jpeg' } }),
    );
    await get(TILE);

    expect(storedKeys()).toEqual([]);
  });

  it('does not store original-size output', async () => {
    await get('/img/p1');

    expect(storedKeys()).toEqual([]);
  });

  it('removes every stored size and format when the photo is deleted', async () => {
    await get(TILE);
    await get('/img/p1?w=1600&q=82&fmt=webp');
    await get('/img/p1?w=120&q=70', { Accept: 'image/jpeg' });
    expect(storedKeys()).toHaveLength(3);

    expect((await world.del('p1')).status).toBe(200);

    expect([...world.r2.keys()]).toEqual([]);
    expect((await get(TILE)).response.status).toBe(404);
  });

  it('leaves nothing behind when a resize finishes after the delete', async () => {
    let finish!: () => void;
    const held = new Promise<void>((resolve) => (finish = resolve));
    resize.mockImplementation(async () => {
      await held;
      return new Response('small', { headers: RESIZED });
    });
    const racing = get(TILE);
    await vi.waitFor(() => expect(resize).toHaveBeenCalled());
    await world.del('p1');
    finish();
    await racing;

    expect(storedKeys()).toEqual([]);
  });

  it('leaves nothing behind when a resize lands between the R2 and index deletes', async () => {
    let raced = false;
    world.setHook(async (path) => {
      if (path !== '/delete' || raced) return;
      raced = true;
      await get(TILE);
      expect(storedKeys()).toHaveLength(1);
    });
    await world.del('p1');

    expect(raced).toBe(true);
    expect(storedKeys()).toEqual([]);
    expect((await get(TILE)).response.status).toBe(404);
  });

  it('reports a failed final cleanup, and a retry of the delete finishes it', async () => {
    let raced = false;
    world.setHook(async (path) => {
      if (path !== '/delete' || raced) return;
      raced = true;
      await get(TILE);
      world.failR2Deletes(3);
    });
    expect((await world.del('p1')).status).toBe(500);
    expect(storedKeys()).toHaveLength(1);

    expect((await world.del('p1')).status).toBe(404);
    expect(storedKeys()).toEqual([]);
  });

  it('removes a leftover copy of a deleted photo the first time it is requested', async () => {
    await get(TILE);
    const [key] = storedKeys();
    const bytes = world.r2.get(key)!;
    await world.del('p1');
    world.r2.set(key, bytes);

    await get(TILE);

    expect(storedKeys()).toEqual([]);
    expect((await get(TILE)).response.status).toBe(404);
  });

  it('keeps stored copies when the index is down', async () => {
    await get(TILE);
    cache.store.clear();
    world.setHook(() => new Response('down', { status: 500 }));
    await get(TILE);

    expect(storedKeys()).toHaveLength(1);
  });
});

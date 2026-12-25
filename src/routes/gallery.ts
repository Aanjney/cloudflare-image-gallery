import type { Context } from 'hono';
import { getEdgeCache } from '../app/cache';
import { IMAGE_EDGE_TTL_SECONDS, LIST_FRESH_SECONDS, PRIVATE_NO_STORE } from '../app/cacheControl';
import { listImages } from '../do/client';
import { GALLERY_FIRST_PAGE_PATH, PUBLIC_PATHS, firstPageCacheKey } from '../domain/contract';
import { buildGalleryShell, buildGalleryTail } from '../pages/gallery';
import type { Env, GalleryApp, ListResponse } from '../types';
import type { ListedPage } from '../pages/gallery/script';
import { indexFailureResponse } from './errors';

type ListParams = { cursor?: string; limit?: string; q?: string };

const FIRST_PAGE_PARAMS: ListParams = {
  limit: new URLSearchParams(GALLERY_FIRST_PAGE_PATH.split('?')[1]).get('limit') ?? undefined,
};

/** After this the page goes out without photos and its script asks the API, which retries. */
const FIRST_PAGE_TIMEOUT_MS = 4000;

type GalleryContext = Context<{ Bindings: Env }>;

/** Set on the edge entry only. */
const LISTED_AT_HEADER = 'X-Listed-At';

/**
 * The page may use an entry as long as its photos may be at the edge, so nobody waits for the
 * index. The API answers with it for a minute. Both share one entry, so one purge clears both.
 */
const readFirstPage = async (c: GalleryContext) => {
  const entry = await getEdgeCache().match(firstPageCacheKey(new URL(c.req.url).origin));
  if (!entry) return null;
  const listedAt = Number(entry.headers.get(LISTED_AT_HEADER));
  return { entry, listedAt, isFresh: Date.now() - listedAt < LIST_FRESH_SECONDS * 1000 };
};

// A put racing an upload or delete purge can keep a stale first page. The API stops using it after
// a minute and replaces it. Fencing it needs an index version to re-check, so that is accepted.
const storeFirstPage = (c: GalleryContext, data: ListResponse, listedAt: number) =>
  getEdgeCache().put(
    firstPageCacheKey(new URL(c.req.url).origin),
    Response.json(data, {
      headers: {
        'Cache-Control': `public, s-maxage=${IMAGE_EDGE_TTL_SECONDS}`,
        [LISTED_AT_HEADER]: String(listedAt),
      },
    }),
  );

const listFirstPage = async (c: GalleryContext) => {
  const listedAt = Date.now();
  const listed = await listImages(c.env, FIRST_PAGE_PARAMS);
  if (listed.ok) c.executionCtx.waitUntil(storeFirstPage(c, listed.data, listedAt));
  return { listed, listedAt };
};

const LIST_CACHE = `public, max-age=30, s-maxage=${LIST_FRESH_SECONDS}`;

const firstPageOrNull = async (c: GalleryContext): Promise<ListedPage | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), FIRST_PAGE_TIMEOUT_MS);
  });
  const read = async () => {
    const cached = await readFirstPage(c);
    if (cached) {
      if (!cached.isFresh) c.executionCtx.waitUntil(listFirstPage(c));
      return { ...((await cached.entry.json()) as ListResponse), listedAt: cached.listedAt };
    }
    const { listed, listedAt } = await listFirstPage(c);
    return listed.ok ? { ...listed.data, listedAt } : null;
  };
  return Promise.race([read().catch(() => null), timeout]).finally(() => clearTimeout(timer));
};

export const registerGalleryRoutes = (app: GalleryApp) => {
  app.get('/api/health', (c) => c.json({ ok: true, now: new Date().toISOString() }));

  app.get(PUBLIC_PATHS.images, async (c) => {
    const url = new URL(c.req.url);
    if (url.pathname + url.search === GALLERY_FIRST_PAGE_PATH) {
      const cached = await readFirstPage(c);
      if (cached?.isFresh) {
        return new Response(cached.entry.body, {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': LIST_CACHE },
        });
      }
      const { listed } = await listFirstPage(c);
      if (!listed.ok) return indexFailureResponse(listed);
      return c.json(listed.data, 200, { 'Cache-Control': LIST_CACHE });
    }

    const q = c.req.query('q');
    const listed = await listImages(c.env, {
      cursor: c.req.query('cursor'),
      limit: c.req.query('limit'),
      q,
    });
    if (!listed.ok) return indexFailureResponse(listed);
    return c.json(listed.data, 200, { 'Cache-Control': q ? PRIVATE_NO_STORE : LIST_CACHE });
  });

  // The shell goes out before the index answers, so the title and fonts never wait for the photos.
  app.get('/', (c) => {
    const encoder = new TextEncoder();
    const firstPage = firstPageOrNull(c);
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode(buildGalleryShell(new URL('/', c.req.url).toString())));
        controller.enqueue(encoder.encode(buildGalleryTail(await firstPage)));
        controller.close();
      },
    });
    return c.body(body, 200, {
      'Content-Type': 'text/html; charset=UTF-8',
      'Cache-Control': 'no-cache',
    });
  });
};

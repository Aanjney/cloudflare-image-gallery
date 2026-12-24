import type { Context } from 'hono';
import { getEdgeCache } from '../app/cache';
import { PRIVATE_NO_STORE } from '../app/cacheControl';
import { listImages } from '../do/client';
import { GALLERY_FIRST_PAGE_PATH, PUBLIC_PATHS, firstPageCacheKey } from '../domain/contract';
import { buildGalleryShell, buildGalleryTail } from '../pages/gallery';
import type { Env, GalleryApp, ListResponse } from '../types';
import { indexFailureResponse } from './errors';

type ListParams = { cursor?: string; limit?: string; q?: string };

const FIRST_PAGE_PARAMS: ListParams = {
  limit: new URLSearchParams(GALLERY_FIRST_PAGE_PATH.split('?')[1]).get('limit') ?? undefined,
};

/** After this the page goes out without photos and its script asks the API, which retries. */
const FIRST_PAGE_TIMEOUT_MS = 4000;

const listResponse = async (
  c: Context<{ Bindings: Env }>,
  params: ListParams,
  edgeKey: string | null,
): Promise<Response> => {
  const cache = getEdgeCache();
  const cached = edgeKey && (await cache.match(edgeKey));
  if (cached) return cached;

  const listed = await listImages(c.env, params);
  if (!listed.ok) return indexFailureResponse(listed);

  const listResp = c.json(listed.data, 200, {
    'Cache-Control': params.q ? PRIVATE_NO_STORE : 'public, max-age=30, s-maxage=60',
  });
  // A put racing an upload or delete purge can keep a stale first page until s-maxage.
  // Fencing it needs an index version to re-check, so that bound is accepted instead.
  if (edgeKey) c.executionCtx.waitUntil(cache.put(edgeKey, listResp.clone()));
  return listResp;
};

const firstPageOrNull = async (c: Context<{ Bindings: Env }>): Promise<ListResponse | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), FIRST_PAGE_TIMEOUT_MS);
  });
  const read = async () => {
    const resp = await listResponse(
      c,
      FIRST_PAGE_PARAMS,
      firstPageCacheKey(new URL(c.req.url).origin),
    );
    return resp.ok ? ((await resp.json()) as ListResponse) : null;
  };
  return Promise.race([read().catch(() => null), timeout]).finally(() => clearTimeout(timer));
};

export const registerGalleryRoutes = (app: GalleryApp) => {
  app.get('/api/health', (c) => c.json({ ok: true, now: new Date().toISOString() }));

  app.get(PUBLIC_PATHS.images, (c) => {
    const url = new URL(c.req.url);
    const isFirstPage = url.pathname + url.search === GALLERY_FIRST_PAGE_PATH;
    return listResponse(
      c,
      { cursor: c.req.query('cursor'), limit: c.req.query('limit'), q: c.req.query('q') },
      isFirstPage ? firstPageCacheKey(url.origin) : null,
    );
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

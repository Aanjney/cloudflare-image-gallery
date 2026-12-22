import { getEdgeCache, putWhileIndexed } from '../app/cache';
import { IMAGE_EDGE_TTL_SECONDS, PRIVATE_NO_STORE } from '../app/cacheControl';
import {
  buildR2ImageResponse,
  buildTransformedImageResponse,
  NEGOTIATED_VARY,
  notModifiedIfMatch,
  r2ObjectEtag,
} from '../app/mediaResponse';
import { RETRY_POLICIES, retry } from '../app/retry';
import { getImageMeta } from '../do/client';
import { PUBLIC_PATHS } from '../domain/contract';
import {
  formatPref,
  imageCacheKey,
  mediaUrl,
  snapVariant,
  storedVariantKey,
  variantKey,
} from '../domain/imageVariants';
import type { Env, GalleryApp } from '../types';
import { indexFailureResponse, notFoundResponse } from './errors';

const TRAILING_SLASHES = /\/+$/;

const buildImageOrigin = (env: Env, key: string) =>
  env.R2_PUBLIC_HOST ? `https://${env.R2_PUBLIC_HOST.replace(TRAILING_SLASHES, '')}/${key}` : null;

const numberParam = (raw: string | undefined): number | undefined => {
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
};

const RESIZE_TIMEOUT_MS = 15000;

const getR2Object = (env: Env, key: string) =>
  retry(() => env.IMAGES_BUCKET.get(key), { ...RETRY_POLICIES.r2Read, label: 'R2 get' });

const getStoredVariant = (env: Env, key: string) =>
  retry(() => env.IMAGES_BUCKET.get(key), {
    ...RETRY_POLICIES.storedVariantRead,
    label: 'R2 variant get',
  }).catch(() => null);

/**
 * Cloudflare reports a real resize as `internal=ok/...`, or `internal=ram/...` when it still had the
 * source in memory. Without that, or with `err=`, the body can be the full original.
 */
const wasResized = (resp: Response) => {
  const result = resp.headers.get('cf-resized') ?? '';
  return result.startsWith('internal=') && !result.includes('err=');
};

/** Runs after every store and every stored hit, so a copy that outlives its photo is served at most once more. */
const dropVariantIfDeleted = async (env: Env, id: string, key: string) => {
  const found = await getImageMeta(env, id);
  if (found.ok || found.kind !== 'notFound') return;
  await retry(() => env.IMAGES_BUCKET.delete(key), RETRY_POLICIES.r2Delete);
};

const storeVariant = async (env: Env, id: string, key: string, resp: Response) => {
  try {
    await env.IMAGES_BUCKET.put(key, await resp.arrayBuffer(), {
      httpMetadata: { contentType: resp.headers.get('Content-Type') ?? undefined },
    });
    await dropVariantIfDeleted(env, id, key);
  } catch (err) {
    console.error(`could not store resized image: key=${key}`, err);
  }
};

const stillIndexed = (env: Env, id: string) => async () => (await getImageMeta(env, id)).ok;

export const registerMediaRoutes = (app: GalleryApp) => {
  app.get(`${PUBLIC_PATHS.media}:id`, async (c) => {
    const cache = getEdgeCache();
    const id = c.req.param('id');
    const cacheReq = new Request(mediaUrl(new URL(c.req.url).origin, id));
    const cached = await cache.match(cacheReq);
    const ifNoneMatch = c.req.header('if-none-match');
    if (cached) return notModifiedIfMatch(ifNoneMatch, cached.headers.get('ETag')) ?? cached;

    const found = await getImageMeta(c.env, id);
    if (!found.ok) return indexFailureResponse(found);

    const meta = found.data;
    const obj = await getR2Object(c.env, meta.key);
    if (!obj || !obj.body) return notFoundResponse();

    const notModified = notModifiedIfMatch(ifNoneMatch, r2ObjectEtag(obj, meta));
    if (notModified) return notModified;

    const resp = buildR2ImageResponse(obj, meta);
    c.executionCtx.waitUntil(
      putWhileIndexed(cache, cacheReq, resp.clone(), stillIndexed(c.env, id)),
    );
    return resp;
  });

  app.get(`${PUBLIC_PATHS.img}:id`, async (c) => {
    const cache = getEdgeCache();
    const id = c.req.param('id');
    const { width, quality } = snapVariant(
      numberParam(c.req.query('w')),
      numberParam(c.req.query('q')),
    );
    const format = c.req.query('fmt') === 'webp' ? 'webp' : formatPref(c.req.header('accept'));
    const origin = new URL(c.req.url).origin;

    const variant = { id, width, quality, format };
    const edgeKey = new Request(imageCacheKey(origin, variant));
    const cached = await cache.match(edgeKey);
    const ifNoneMatch = c.req.header('if-none-match');
    if (cached) {
      return notModifiedIfMatch(ifNoneMatch, cached.headers.get('ETag'), NEGOTIATED_VARY) ?? cached;
    }

    const etag = `"v-${variantKey(variant)}"`;
    const respond = (upstream: Response) => {
      const resp = buildTransformedImageResponse(upstream, etag);
      c.executionCtx.waitUntil(
        putWhileIndexed(cache, edgeKey, resp.clone(), stillIndexed(c.env, id)),
      );
      return resp;
    };

    const storedKey = width ? storedVariantKey(variant) : null;
    const stored = storedKey && (await getStoredVariant(c.env, storedKey));
    if (stored) {
      c.executionCtx.waitUntil(
        dropVariantIfDeleted(c.env, id, storedKey).catch((err) =>
          console.error(`could not drop resized image: key=${storedKey}`, err),
        ),
      );
      const notModified = notModifiedIfMatch(ifNoneMatch, etag, NEGOTIATED_VARY);
      if (notModified) {
        c.executionCtx.waitUntil(stored.body.cancel());
        return notModified;
      }
      const headers = {
        'Content-Type': stored.httpMetadata?.contentType ?? `image/${format}`,
        'Content-Length': String(stored.size),
      };
      return respond(new Response(stored.body, { headers }));
    }

    const found = await getImageMeta(c.env, id);
    if (!found.ok) return indexFailureResponse(found);
    const meta = found.data;

    const effectiveWidth = width && Math.min(width, meta.width || width);
    const rendered = variantKey({ id, width: effectiveWidth, quality, format });

    const notModified = notModifiedIfMatch(ifNoneMatch, etag, NEGOTIATED_VARY);
    if (notModified) return notModified;

    const resp = await fetch(buildImageOrigin(c.env, meta.key) || mediaUrl(origin, id), {
      signal: AbortSignal.timeout(RESIZE_TIMEOUT_MS),
      cf: {
        image: { width: effectiveWidth, quality, format },
        cacheEverything: true,
        cacheTtl: IMAGE_EDGE_TTL_SECONDS,
        cacheKey: `img-${rendered}`,
      },
    }).catch(() => null);

    if (!resp?.ok) {
      const obj = await getR2Object(c.env, meta.key);
      if (!obj?.body) return notFoundResponse();
      const fallback = buildR2ImageResponse(obj, meta);
      fallback.headers.set('Cache-Control', PRIVATE_NO_STORE);
      return fallback;
    }

    const final = respond(resp);
    if (storedKey && wasResized(resp)) {
      c.executionCtx.waitUntil(storeVariant(c.env, id, storedKey, final.clone()));
    }
    return final;
  });
};

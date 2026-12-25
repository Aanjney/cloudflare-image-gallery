import { NEGOTIATED_VARY } from '../app/mediaResponse';
import { FAVICON_SVG } from '../favicon';
import { listImages } from '../do/client';
import { LIST_LIMITS } from '../domain/contract';
import { SITEMAP_IMAGE_VARIANT, formatPref, imagePath } from '../domain/imageVariants';
import { FONTS, FONT_PATH } from '../pages/gallery/fonts';
import { CREDITS, CREDITS_PATH, PHOTOS, PHOTOS_AVIF, PHOTO_PATH } from '../pages/gallery/photos';
import { SERVICE_WORKER_PATH, serviceWorkerScript } from '../pages/gallery/serviceWorker';
import type { GalleryApp } from '../types';

const faviconHeaders = {
  'Content-Type': 'image/svg+xml; charset=utf-8',
  'Cache-Control': 'public, max-age=604800, stale-while-revalidate=86400',
};

export const registerSiteMetaRoutes = (app: GalleryApp) => {
  app.get('/favicon.svg', () => new Response(FAVICON_SVG, { headers: faviconHeaders }));

  app.get('/favicon.ico', (c) => c.redirect('/favicon.svg', 301));

  const IMMUTABLE = 'public, max-age=31536000, immutable';
  for (const [name, bytes] of Object.entries(FONTS)) {
    app.get(FONT_PATH + name, (c) =>
      c.body(bytes, 200, { 'Content-Type': 'font/woff2', 'Cache-Control': IMMUTABLE }),
    );
  }
  for (const name of Object.keys(PHOTOS) as (keyof typeof PHOTOS)[]) {
    app.get(PHOTO_PATH + name, (c) => {
      const avif = formatPref(c.req.header('accept')) === 'avif';
      return c.body(avif ? PHOTOS_AVIF[name] : PHOTOS[name], 200, {
        'Content-Type': avif ? 'image/avif' : 'image/webp',
        'Cache-Control': IMMUTABLE,
        Vary: NEGOTIATED_VARY,
      });
    });
  }

  app.get(SERVICE_WORKER_PATH, (c) =>
    c.body(serviceWorkerScript(), 200, {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
    }),
  );

  app.get(CREDITS_PATH, (c) =>
    c.text(CREDITS, 200, { 'Content-Type': 'text/plain; charset=utf-8' }),
  );

  app.get('/robots.txt', (c) =>
    c.text(
      `User-agent: *\nAllow: /\nSitemap: ${new URL('/sitemap.xml', c.req.url).toString()}\n`,
      200,
      { 'Content-Type': 'text/plain; charset=utf-8' },
    ),
  );

  app.get('/sitemap.xml', async (c) => {
    const listed = await listImages(c.env, { limit: LIST_LIMITS.maxPageSize });
    if (!listed.ok) {
      return c.text('Sitemap temporarily unavailable', 503, {
        'Retry-After': '60',
        'Cache-Control': 'no-store',
      });
    }

    const { origin } = new URL(c.req.url);
    const { items } = listed.data;
    // The index lists the newest photo first.
    const lastmod = items.length ? `<lastmod>${items[0].createdAt}</lastmod>` : '';
    const images = items.map(({ id }) => {
      const loc = (origin + imagePath(id, SITEMAP_IMAGE_VARIANT)).replaceAll('&', '&amp;');
      return `<image:image><image:loc>${loc}</image:loc></image:image>`;
    });
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
<url><loc>${origin}/</loc>${lastmod}
${images.join('\n')}
</url>
</urlset>`;
    return c.text(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' });
  });
};

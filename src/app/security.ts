import type { MiddlewareHandler } from 'hono';

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=15552000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  // Responses from fetch and the Cache API have immutable headers, so copy them.
  const headers = new Headers(c.res.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  c.res = new Response(c.res.body, {
    status: c.res.status,
    statusText: c.res.statusText,
    headers,
  });
};

const WWW_PREFIX = /^www\./;

/** Sends http and www requests to https on the bare host, so one origin owns every cache key. */
export const canonicalRedirect: MiddlewareHandler = async (c, next) => {
  const url = new URL(c.req.url);
  const hostname = url.hostname.replace(WWW_PREFIX, '');
  if (url.protocol !== 'http:' && hostname === url.hostname) return next();
  url.protocol = 'https:';
  url.hostname = hostname;
  return c.redirect(url.toString(), 301);
};

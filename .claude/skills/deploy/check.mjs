#!/usr/bin/env node
// Read-only deploy checks. Run from the checkout that is being deployed. Never prints the admin path.
//   node .claude/skills/deploy/check.mjs config               before deploy: is wrangler.toml safe?
//   node .claude/skills/deploy/check.mjs live https://host    after deploy: is the live site right?
import fs from 'node:fs';

const [mode, base, file = 'wrangler.toml'] = process.argv.slice(2);
let failures = 0;
const report = (ok, name, note = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${note ? `: ${note}` : ''}`);
};
const done = () => process.exit(failures ? 1 : 0);

if (!['config', 'live'].includes(mode) || (mode === 'live' && !base?.startsWith('https://'))) {
  console.error('usage: check.mjs config | live https://host');
  process.exit(2);
}

// `config` takes the file as its first argument.
const path = mode === 'config' ? (base ?? 'wrangler.toml') : file;
if (!fs.existsSync(path)) {
  report(false, 'wrangler.toml', 'missing. Deploy needs the production file.');
  done();
}
const toml = fs
  .readFileSync(path, 'utf8')
  .split('\n')
  .filter((line) => !line.trim().startsWith('#'))
  .join('\n');
const value = (key) => toml.match(new RegExp(`\\b${key}["']?\\s*=\\s*["']([^"']*)["']`))?.[1];

if (mode === 'config') {
  report(!/ACCESS_BYPASS_DEV/.test(toml), 'no auth bypass', 'ACCESS_BYPASS_DEV must not appear');
  // Deploy replaces the live vars and routes with what the file has.
  for (const key of ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD', 'ADMIN_PATH']) {
    report(Boolean(value(key)), `${key} is set`);
  }
  report(/^\s*routes?\s*=/m.test(toml), 'routes are set');
  done();
}

const request = (url, headers) =>
  fetch(new URL(url, base), { headers, redirect: 'manual', signal: AbortSignal.timeout(20000) });
const check = async (name, fn) => {
  try {
    const [ok, note] = await fn();
    report(ok, name, note);
  } catch (err) {
    // The message can hold the URL, so print only the error type.
    report(false, name, err.cause?.code ?? err.name);
  }
};
const describe = (res) => `${res.status}, ${res.headers.get('cache-control')}`;

await check('gallery page', async () => {
  const res = await request('/');
  const cache = res.headers.get('cache-control') ?? '';
  const secure = res.headers.get('x-content-type-options') === 'nosniff';
  return [res.status === 200 && cache.includes('no-cache') && secure, describe(res)];
});

let id;
await check('photo list', async () => {
  const res = await request('/api/images?limit=200');
  const cache = res.headers.get('cache-control') ?? '';
  id = res.ok ? (await res.json()).items[0]?.id : undefined;
  return [Boolean(id) && cache.includes('public'), describe(res)];
});

await check('image variant', async () => {
  if (!id) return [false, 'no photo id'];
  const res = await request(`/img/${id}?w=480&q=78`, { accept: 'image/avif,image/webp' });
  const type = res.headers.get('content-type') ?? '';
  // A failed resize falls back to the original with "private, no-store".
  const cache = res.headers.get('cache-control') ?? '';
  await res.body?.cancel();
  const resized = /image\/(avif|webp)/.test(type) && cache.includes('immutable');
  return [res.status === 200 && resized, `${type}, ${describe(res)}`];
});

const admin = `/${(value('ADMIN_PATH') || '/_admin').replace(/^\/+|\/+$/g, '')}`;
const rejected = (res) =>
  [401, 403].includes(res.status) ||
  (res.status === 302 &&
    new URL(res.headers.get('location'), base).hostname.endsWith('.cloudflareaccess.com'));
for (const [name, suffix] of [
  ['admin page', '/'],
  ['admin stats', '/api/stats'],
]) {
  await check(`${name} rejects anonymous`, async () => {
    const res = await request(admin + suffix);
    return [rejected(res), String(res.status)];
  });
}
done();

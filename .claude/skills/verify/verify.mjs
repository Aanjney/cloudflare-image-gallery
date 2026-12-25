#!/usr/bin/env node
// Runs the app locally, seeds photos, and checks it in a real browser through the DevTools protocol.
//   node .claude/skills/verify/verify.mjs           run all checks, then stop
//   node .claude/skills/verify/verify.mjs --serve   start and seed, then wait for Ctrl-C
// Env: CHROME_PATH, VERIFY_PORT (default 8790).
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PORT = Number(process.env.VERIFY_PORT || 8790);
// https, because the app redirects every http request to https.
const BASE = `https://127.0.0.1:${PORT}`;
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-verify-'));
const SIZES = [
  { width: 1440, height: 900, touch: false },
  { width: 820, height: 1180, touch: true },
  { width: 390, height: 844, touch: true },
];
const SEEDS = 8;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};

let failures = 0;
async function check(name, fn) {
  try {
    const note = await fn();
    console.log(`PASS ${name}${note ? `: ${note}` : ''}`);
  } catch (err) {
    failures++;
    console.log(`FAIL ${name}: ${String(err.message).split('\n')[0]}`);
  }
}

// ---- cleanup ----
const cleanups = [];
function cleanup() {
  while (cleanups.length) {
    try {
      cleanups.pop()();
    } catch {
      /* already gone */
    }
  }
}
process.on('exit', cleanup);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130));

function killGroup(child) {
  cleanups.push(() => process.kill(-child.pid, 'SIGKILL'));
}

// ---- server ----
const ping = () =>
  new Promise((resolve) => {
    import('node:https').then(({ get }) => {
      const req = get(`${BASE}/api/health`, { rejectUnauthorized: false }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', () => resolve(0));
      req.setTimeout(2000, () => req.destroy());
    });
  });

const portBusy = () =>
  new Promise((resolve) => {
    import('node:net').then(({ connect }) => {
      const socket = connect(PORT, '127.0.0.1');
      socket.on('connect', () => (socket.destroy(), resolve(true)));
      socket.on('error', () => resolve(false));
    });
  });

/** workerd needs glibc 2.35. Older Linux hosts run wrangler inside a container. */
function needsContainer() {
  if (process.platform !== 'linux') return false;
  const [major, minor] = (process.report.getReport().header.glibcVersionRuntime || '0.0')
    .split('.')
    .map(Number);
  return major < 2 || (major === 2 && minor < 35);
}

async function startServer() {
  assert(!(await portBusy()), `port ${PORT} is in use. Set VERIFY_PORT to a free port.`);
  const wrangler = path.join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
  assert(fs.existsSync(wrangler), 'wrangler is not installed. Run: npm ci');

  // Built from the example, never from wrangler.toml, which may hold production values.
  const config = path.join(OUT, 'wrangler.toml');
  const example = fs.readFileSync(path.join(ROOT, 'wrangler.toml.example'), 'utf8');
  const main = `main = ${JSON.stringify(path.join(ROOT, 'src/index.ts'))}`;
  fs.writeFileSync(config, example.replace(/^main\s*=.*$/m, main));
  const args = [wrangler, 'dev', '--config', config, '--ip', '127.0.0.1', '--port', String(PORT)];
  args.push('--local-protocol', 'https', '--persist-to', path.join(OUT, 'state'));
  // The bypass exists only on this command line.
  args.push('--var', 'ACCESS_BYPASS_DEV:true');

  const logFile = path.join(OUT, 'server.log');
  const log = fs.openSync(logFile, 'a');
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith('CLOUDFLARE_')),
  );
  let server;
  if (needsContainer()) {
    const image = 'node:22-bookworm-slim';
    try {
      execFileSync('docker', ['image', 'inspect', image], { stdio: 'ignore' });
    } catch {
      execFileSync('docker', ['pull', '-q', image], { stdio: 'ignore', timeout: 300_000 });
    }
    const name = `gallery-verify-${process.pid}`;
    const user = `${process.getuid()}:${process.getgid()}`;
    const docker = ['run', '--rm', '--name', name, '--network', 'host', '--user', user];
    docker.push('-e', `HOME=${OUT}`, '-v', `${ROOT}:${ROOT}:ro`, '-v', `${OUT}:${OUT}`, '-w', OUT);
    docker.push(image, 'node', ...args);
    server = spawn('docker', docker, { stdio: ['ignore', log, log], detached: true, env });
    killGroup(server);
    cleanups.push(() => execFileSync('docker', ['rm', '-f', name], { stdio: 'ignore' }));
  } else {
    server = spawn(process.execPath, args, {
      stdio: ['ignore', log, log],
      detached: true,
      cwd: OUT,
      env,
    });
    killGroup(server);
  }
  let spawnError;
  server.on('error', (err) => (spawnError = err));

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if ((await ping()) === 200) return needsContainer() ? 'in docker' : 'native';
    // wrangler stays alive after a failed build, so read the log too.
    const failed = fs.readFileSync(logFile, 'utf8').includes('Build failed');
    if (failed || spawnError || server.exitCode !== null) break;
    await sleep(250);
  }
  const tail = fs.readFileSync(logFile, 'utf8').trim().split('\n').slice(-15).join('\n');
  throw new Error(`server did not start (${logFile})\n${spawnError?.message ?? tail}`);
}

// ---- browser ----
function findChrome() {
  if (process.env.CHROME_PATH) {
    assert(fs.existsSync(process.env.CHROME_PATH), 'CHROME_PATH does not exist');
    return process.env.CHROME_PATH;
  }
  const dirs = (process.env.PATH || '').split(path.delimiter);
  for (const name of ['google-chrome', 'chromium', 'chromium-browser']) {
    const found = dirs.map((d) => path.join(d, name)).find((p) => fs.existsSync(p));
    if (found) return found;
  }
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort().reverse() : []);
  for (const build of list(cache).filter((n) => n.startsWith('chromium-'))) {
    for (const sub of list(path.join(cache, build)).filter((n) => n.startsWith('chrome-linux'))) {
      const found = path.join(cache, build, sub, 'chrome');
      if (fs.existsSync(found)) return found;
    }
  }
  throw new Error('no Chrome or Chromium found. Set CHROME_PATH.');
}

async function startBrowser() {
  assert(globalThis.WebSocket, 'Node 22 or newer is required');
  const flags = ['--headless=new', '--no-sandbox', '--no-first-run', '--hide-scrollbars'];
  flags.push('--ignore-certificate-errors', '--remote-debugging-port=0');
  flags.push(`--user-data-dir=${path.join(OUT, 'chrome')}`, 'about:blank');
  const chrome = spawn(findChrome(), flags, {
    stdio: ['ignore', 'ignore', 'pipe'],
    detached: true,
  });
  killGroup(chrome);
  const url = await new Promise((resolve, reject) => {
    let text = '';
    setTimeout(() => reject(new Error('browser did not start')), 20000).unref();
    chrome.on('error', reject);
    chrome.on('exit', () => reject(new Error(`browser exited: ${text.slice(-300)}`)));
    chrome.stderr.on('data', (chunk) => {
      text = (text + chunk).slice(-4000);
      const match = text.match(/DevTools listening on (ws:\S+)/);
      if (match) resolve(match[1]);
    });
  });

  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => ((ws.onopen = resolve), (ws.onerror = reject)));
  const pending = new Map();
  const listeners = new Map();
  let seq = 0;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (!msg.id) return listeners.get(msg.sessionId)?.(msg);
    const { resolve, reject, timer } = pending.get(msg.id);
    pending.delete(msg.id);
    clearTimeout(timer);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 20000);
      pending.set(id, { resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  return { send, listeners };
}

/** A tab with its own storage, sized like the given device. */
async function openPage(browser, { width, height, touch }) {
  const { browserContextId } = await browser.send('Target.createBrowserContext');
  const { targetId } = await browser.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
  });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  const errors = [];
  browser.listeners.set(sessionId, ({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails;
      errors.push(d.exception?.description || d.text);
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      errors.push(params.args.map((a) => a.value ?? a.description).join(' '));
    } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      errors.push(`${params.entry.text} ${params.entry.url ?? ''}`);
    } else if (method === 'Page.javascriptDialogOpening') {
      errors.push(`unexpected dialog: ${params.message}`);
      send('Page.handleJavaScriptDialog', { accept: false });
    }
  });
  for (const domain of ['Page', 'Runtime', 'Log', 'DOM']) await send(`${domain}.enable`);
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: touch,
  });
  await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 1 });
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: 'dark' }],
  });

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    }
    return r.result.value;
  };
  const waitFor = async (expression, what, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await evaluate(expression).catch(() => false)) return;
      await sleep(100);
    }
    throw new Error(`timed out waiting for ${what}`);
  };
  const goto = async (url) => {
    await send('Page.navigate', { url: BASE + url });
    await waitFor(
      `location.href === ${JSON.stringify(BASE + url)} && document.readyState === 'complete'`,
      url,
    );
  };
  /** Real input at the element's center: a tap on touch sizes, else a mouse click. */
  const press = async (selector) => {
    const q = JSON.stringify(selector);
    const locate = () =>
      evaluate(`(() => {
      const el = document.querySelector(${q});
      if (!el) return { error: 'missing' };
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + Math.min(r.height / 2, 100);
      const hit = document.elementFromPoint(x, y);
      return hit && el.contains(hit) ? { x, y } : { error: 'hidden or covered' };
    })()`);
    let point = await locate();
    // The page takes no clicks while a view transition runs, which is under half a second.
    for (let i = 0; point.error && i < 15; i++) {
      await sleep(100);
      point = await locate();
    }
    assert(!point.error, `${selector} is ${point.error}`);
    if (touch) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
      }
    }
  };
  const swipeLeft = async () => {
    const y = height / 2;
    const at = (x) => [{ x, y }];
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(width * 0.8) });
    // The repeated last point ends the gesture at rest. A fling would swallow the next tap.
    for (const f of [0.6, 0.4, 0.2, 0.2]) {
      await sleep(60);
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(width * f) });
    }
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const key = async (name, code) => {
    const params = { key: name, code: name, windowsVirtualKeyCode: code };
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...params });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
  };
  const shot = async (name, fullPage = true) => {
    // A fixed header would otherwise land in the middle of a full-page image.
    // Rows with content-visibility:auto below the fold would come out blank, so force them to paint.
    if (fullPage) {
      await evaluate(`scrollTo({ top: 0, behavior: 'instant' });
        document.head.insertAdjacentHTML('beforeend', '<style>*{content-visibility:visible!important}</style>')`);
    }
    await evaluate('document.fonts.ready.then(() => true)');
    await sleep(350); // let fades and transitions finish
    const { data } = await send('Page.captureScreenshot', { captureBeyondViewport: fullPage });
    fs.writeFileSync(path.join(OUT, `${width}-${name}.png`), Buffer.from(data, 'base64'));
  };
  const close = () => browser.send('Target.disposeBrowserContext', { browserContextId });
  return { send, evaluate, waitFor, goto, press, swipeLeft, key, shot, close, errors };
}

// ---- seed data ----
/** Draws a numbered test picture in the page and returns it as a JPEG data URL. */
const drawPhoto = `(i, label) => {
  const [w, h] = [[1200, 800], [800, 1200], [1000, 1000], [1600, 900]][i % 4];
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d');
  const fill = g.createLinearGradient(0, 0, w, h);
  fill.addColorStop(0, 'hsl(' + i * 47 + ',60%,55%)');
  fill.addColorStop(1, 'hsl(' + (i * 47 + 90) + ',50%,20%)');
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'white';
  g.font = 'bold 110px sans-serif';
  g.textAlign = 'center';
  g.fillText(label, w / 2, h / 2);
  return c.toDataURL('image/jpeg', 0.85);
}`;

async function seed(browser) {
  const page = await openPage(browser, SIZES[0]);
  await page.goto('/_admin/');
  await page.evaluate(`(async () => {
    for (let i = 0; i < ${SEEDS}; i++) {
      const blob = await (await fetch((${drawPhoto})(i, 'SEED ' + (i + 1)))).blob();
      const form = new FormData();
      form.append('file', blob, 'seed-' + (i + 1) + '.jpg');
      const [w, h] = [[1200, 800], [800, 1200], [1000, 1000], [1600, 900]][i % 4];
      const fields = { width: w, height: h, location: 'SEED ' + (i + 1), year: '2024', filmStock: 'TEST 400' };
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      const res = await fetch('/_admin/api/upload', { method: 'POST', body: form });
      if (!res.ok) throw new Error('seed upload failed: ' + res.status + ' ' + await res.text());
    }
  })()`);
  await page.close();
}

// ---- checks ----
const COUNT = `fetch('/api/images?limit=200', { cache: 'reload' }).then(r => r.json()).then(d => d.items.length)`;
const NO_OVERFLOW = 'document.documentElement.scrollWidth <= innerWidth';
const THEME = 'document.documentElement.dataset.theme';
const COUNTER = `document.getElementById('carouselCounter').textContent`;
const VIEWER_LOADED = `(() => { const i = document.getElementById('carouselImg');
  return i.complete && i.naturalWidth > 0 && !i.classList.contains('loading'); })()`;

async function checkSize(browser, size) {
  const page = await openPage(browser, size);
  const { width, touch } = size;
  const name = (what) => `${width} ${what}`;
  const counterStarts = (n) =>
    page.waitFor(`${COUNTER}.startsWith('${String(n).padStart(2, '0')} /')`, `photo ${n}`);

  await check(name('gallery'), async () => {
    await page.goto('/');
    const total = await page.evaluate(COUNT);
    await page.waitFor(`document.querySelectorAll('.frame').length === ${total}`, `${total} tiles`);
    // Scroll through so that lazy images load.
    await page.evaluate(`(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
        scrollTo({ top: y, behavior: 'instant' });
        await new Promise(r => setTimeout(r, 40));
      }
      scrollTo({ top: 0, behavior: 'instant' });
    })()`);
    await page.waitFor(
      `[...document.querySelectorAll('.frame img')].every(i => i.complete && i.naturalWidth > 0)`,
      'all images to load',
    );
    // Photos once flashed orange as they scrolled in, from an animated cover over each one.
    const cover = `getComputedStyle(document.querySelector('.frame.loaded .shot'), '::after').animationName`;
    assert((await page.evaluate(cover)) === 'none', 'a photo in the grid has an animated cover');
    // Workers have no clock while a script loads, so a year worked out then reads 1970.
    const legal = await page.evaluate(`document.querySelector('.end-legal').textContent`);
    assert(legal.includes(String(new Date().getFullYear())), `footer says ${legal}`);
    assert(await page.evaluate(NO_OVERFLOW), 'page scrolls sideways');
    await page.shot('gallery');
    return `${total} photos loaded`;
  });

  await check(name('theme toggle'), async () => {
    const before = await page.evaluate(THEME);
    await page.press('#themeToggle');
    await page.waitFor(`${THEME} !== '${before}'`, 'theme to change');
    const after = await page.evaluate(THEME);
    await page.goto('/');
    assert((await page.evaluate(THEME)) === after, 'theme was lost on reload');
    await page.waitFor(`document.querySelector('.frame.loaded img')`, 'tiles');
    await page.shot(`gallery-${after}`, false);
    await page.press('#themeToggle');
    await page.waitFor(`${THEME} === '${before}'`, 'theme to change back');
    return `${before} to ${after}, kept after reload`;
  });

  await check(name('contact sheet'), async () => {
    await page.press('#sheetToggle');
    await page.waitFor(`document.body.classList.contains('sheet')`, 'contact sheet');
    assert(await page.evaluate(NO_OVERFLOW), 'page scrolls sideways');
    await page.shot('sheet', false);
    await page.press('#sheetToggle');
    await page.waitFor(`!document.body.classList.contains('sheet')`, 'prints');
    // From the page end, both presses leave the camera in place.
    const cameraTop = `Math.round(document.getElementById('shutter').getBoundingClientRect().top)`;
    await page.evaluate(`scrollTo({ top: 1e6, behavior: 'instant' })`);
    const top = await page.evaluate(cameraTop);
    for (const on of [true, false]) {
      await page.press('#sheetToggle');
      await page.waitFor(`document.body.classList.contains('sheet') === ${on}`, 'sheet to change');
      await sleep(600);
      const now = await page.evaluate(cameraTop);
      assert(Math.abs(now - top) < 3, `camera moved from ${top} to ${now}`);
      if (on) await page.shot('sheet-end', false);
    }
  });

  await check(name('film strip'), async () => {
    await page.goto('/');
    // The entrance slide uses `translate`, so `transform` is the running film alone.
    const position = `new DOMMatrix(getComputedStyle(document.getElementById('strip')).transform).e`;
    await page.waitFor(`${position} > 0`, 'film to move');
    await page.press('#cartridge');
    await sleep(100);
    const paused = await page.evaluate(position);
    await sleep(200);
    assert((await page.evaluate(position)) === paused, 'film moves while paused');
  });

  await check(name('roll button'), async () => {
    await page.press('.roll-open');
    await page.waitFor(`document.getElementById('carousel').open`, 'viewer to open');
    const inRoll = await page.evaluate(
      `document.querySelector('.roll').querySelectorAll('.frame').length`,
    );
    const total = Number((await page.evaluate(COUNTER)).split('/')[1]);
    assert(total === inRoll, `viewer has ${total} photos, the roll has ${inRoll}`);
    await page.press('.carousel-close');
    await page.waitFor(`!document.getElementById('carousel').open`, 'viewer to close');
  });

  await check(name('mail'), async () => {
    await page.press('#mailToggle');
    await page.waitFor(`document.getElementById('mail').matches(':popover-open')`, 'mail card');
    await page.shot('mail', false);
    await page.press('#mailToggle');
    await page.waitFor(
      `!document.getElementById('mail').matches(':popover-open')`,
      'mail card to close',
    );
  });

  await check(name('camera'), async () => {
    await page.press('#shutter');
    await page.waitFor(`document.querySelectorAll('.print.fresh').length === 1`, 'a print');
    assert(await page.evaluate(NO_OVERFLOW), 'page scrolls sideways');
    await sleep(2200); // the print develops
    await page.shot('camera', false);
  });

  await check(name(`carousel (${touch ? 'tap and swipe' : 'mouse and keys'})`), async () => {
    await page.press('.frame');
    await page.waitFor(`document.getElementById('carousel').open`, 'viewer to open');
    await page.waitFor(VIEWER_LOADED, 'viewer image');
    const ring = `getComputedStyle(document.activeElement).outlineStyle`;
    assert((await page.evaluate(ring)) === 'none', 'focus ring shows after a click');
    const first = Number((await page.evaluate(COUNTER)).split('/')[0]);
    const total = await page.evaluate(`document.querySelectorAll('.frame').length`);
    const at = (step) => ((first - 1 + step) % total) + 1;
    await page.press('.carousel-next');
    await counterStarts(at(1));
    if (touch) await page.swipeLeft();
    else await page.key('ArrowRight', 39);
    await counterStarts(at(2));
    await page.waitFor(VIEWER_LOADED, 'viewer image');
    await page.shot('carousel', false);
    await page.press('.carousel-close');
    await page.waitFor(`!document.getElementById('carousel').open`, 'viewer to close');
  });

  const location = `UPLOAD ${width}`;
  await check(name('admin upload'), async () => {
    await page.goto('/_admin/');
    const file = path.join(OUT, `upload-${width}.jpg`);
    const data = await page.evaluate(`(${drawPhoto})(${width % 7}, '${location}')`);
    fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
    const before = await page.evaluate(COUNT);
    const { root } = await page.send('DOM.getDocument');
    const { nodeId } = await page.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: '#filePicker',
    });
    await page.send('DOM.setFileInputFiles', { nodeId, files: [file] });
    await page.waitFor(`document.querySelector('.queue-item')`, 'queued photo');
    await page.press('#queueFields .cans button');
    await page.evaluate(`(() => {
      const input = document.querySelector('#queueFields [data-field="location"]');
      input.value = '${location}';
      input.dispatchEvent(new Event('input'));
    })()`);
    assert(await page.evaluate(NO_OVERFLOW), 'page scrolls sideways');
    await page.shot('admin-queue');
    await page.press('#startUpload');
    await page.waitFor(
      `document.getElementById('uploadStatus').textContent === '1 photo uploaded'`,
      'upload to finish',
    );
    await page.waitFor(
      `document.querySelector('.roll .manage-title').textContent.toUpperCase() === '${location}'`,
      'the new photo at the top of the archive',
    );
    assert((await page.evaluate(COUNT)) === before + 1, 'photo count did not go up by one');
  });

  const found = `(() => {
    const titles = [...document.querySelectorAll('.manage-title')];
    return titles.length === 1 && titles[0].textContent.toUpperCase();
  })()`;
  await check(name('admin manage'), async () => {
    await page.evaluate(`(() => {
      const s = document.getElementById('searchInput');
      s.value = '${location}';
      s.dispatchEvent(new Event('input'));
    })()`);
    await page.waitFor(`${found} === '${location}'`, 'the uploaded photo in search results');
    await page.waitFor(
      `/^\\d+ photos/.test(document.getElementById('stats').textContent)`,
      'stats',
    );
    await page.waitFor(`document.querySelector('.manage-thumb img').naturalWidth > 0`, 'thumbnail');
    assert(await page.evaluate(NO_OVERFLOW), 'page scrolls sideways');
    await page.shot('admin-manage');
    return 'search found the upload';
  });

  await check(name('admin edit'), async () => {
    const editorOpen = `document.getElementById('editor').open`;
    await page.press('.manage-frame');
    await page.waitFor(editorOpen, 'editor to open');
    assert(await page.evaluate(NO_OVERFLOW), 'page scrolls sideways');
    await page.shot('admin-edit', false);
    await page.evaluate(`(() => {
      const input = document.querySelector('#editorFields [data-field="year"]');
      input.value = '2025';
      input.dispatchEvent(new Event('input'));
    })()`);
    await page.press('#editorSave');
    await page.waitFor(`!${editorOpen} && ${found} === '${location}, 2025'`, 'the saved year');
    await page.press('.manage-frame');
    await page.press('#editorDelete');
    await page.press('#editorKeep');
    await page.press('#editorClose');
    await page.waitFor(`!${editorOpen}`, 'editor to close');
    return 'saved, and Keep it deleted nothing';
  });

  await check(name('saved page'), async () => {
    await page.goto('/');
    const saved = `caches.open('gallery-page-v1').then(c => c.match('/')).then(r => !!r)`;
    await page.waitFor(saved, 'the service worker to save the page', 12000);
    // Pretend the page was saved before the upload above.
    await page.evaluate(`caches.open('gallery-page-v1').then(async (cache) => {
      const saved = await cache.match('/');
      const html = (await saved.text()).replace(/const FIRST_PAGE = (.*);/, (_, json) => {
        const list = JSON.parse(json);
        list.items = list.items.filter((item) => item.location !== '${location}');
        return 'const FIRST_PAGE = ' + JSON.stringify(list) + ';';
      });
      await cache.put('/', new Response(html, { headers: saved.headers }));
    })`);
    await page.goto('/');
    assert(
      (await page.evaluate(`performance.getEntriesByType('navigation')[0].workerStart`)) > 0,
      'the service worker did not answer',
    );
    const total = await page.evaluate(COUNT);
    await page.waitFor(`document.querySelectorAll('.frame').length === ${total}`, `${total} tiles`);
    return 'the older page caught up with the upload';
  });

  await check(name('console'), async () => {
    assert(
      !page.errors.length,
      `${page.errors.length} error(s): ${page.errors.join(' | ').replaceAll('\n', ' ')}`,
    );
    return 'no errors';
  });
  await page.close();
}

// ---- main ----
try {
  const serve = process.argv.includes('--serve');
  if (!serve) {
    await check('npm test', () => {
      try {
        const out = execFileSync('npm', ['test'], { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' });
        return out.match(/Tests\s+(\d+ passed[^\n]*)/)?.[1];
      } catch (err) {
        fs.writeFileSync(path.join(OUT, 'test.log'), `${err.stdout}\n${err.stderr}`);
        throw new Error(`tests failed, see ${path.join(OUT, 'test.log')}`);
      }
    });
  }
  const mode = await startServer();
  const browser = await startBrowser();
  await seed(browser);
  console.log(`PASS server and seed: ${mode}, ${SEEDS} photos`);
  if (serve) {
    console.log(`Gallery ${BASE}/  Admin ${BASE}/_admin/  (accept the certificate)`);
    console.log(`Log ${path.join(OUT, 'server.log')}. Ctrl-C stops the server.`);
    await new Promise(() => setInterval(() => {}, 1 << 30));
  }
  for (const size of SIZES) await checkSize(browser, size);
} catch (err) {
  failures++;
  console.log(`FAIL setup: ${err.message}`);
}
cleanup();
console.log(
  `${failures ? `${failures} check(s) FAILED` : 'All checks passed'}. Screenshots: ${OUT}`,
);
process.exit(failures ? 1 : 0);

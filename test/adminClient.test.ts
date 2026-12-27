import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { buildAdminHTML } from '../src/pages/admin';
import { buildAdminBody } from '../src/pages/admin/markup';
import { buildAdminScript } from '../src/pages/admin/script';
import { META_FIELDS } from '../src/domain/imageMeta';
import { STOCKS } from '../src/pages/gallery/stocks';

function stripScriptTag(html: string): string {
  return html.replace(/^<script>\s*/, '').replace(/\s*<\/script>\s*$/, '');
}

async function settle() {
  for (let i = 0; i < 30; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
}

function fakeClock() {
  let now = 0;
  let seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    setTimeout: (fn: () => void, ms = 0) => {
      const id = ++seq;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout: (id: number) => {
      timers.delete(id);
    },
    async advance(ms: number) {
      const end = now + ms;
      await settle();
      for (;;) {
        let nextId = -1;
        let next: { at: number; fn: () => void } | null = null;
        for (const [id, t] of timers) {
          if (t.at <= end && (!next || t.at < next.at)) {
            next = t;
            nextId = id;
          }
        }
        if (!next) break;
        timers.delete(nextId);
        now = next.at;
        next.fn();
        await settle();
      }
      now = end;
      await settle();
    },
  };
}

const reply = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

type Upload = {
  name: string;
  fields: Map<string, unknown>;
  xhr: any;
  settled: boolean;
  respond(status: number, body: unknown): Promise<void>;
  fail(): Promise<void>;
};

type FetchImpl = (url: string, init?: any) => unknown;

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Runs the real console script on the real markup. */
function runAdmin(fetchImpl: FetchImpl, opts: { crypto?: unknown } = {}) {
  const page = new Window({ url: 'https://example.com/_admin/' });
  const document = page.document as any;
  document.body.innerHTML = buildAdminBody();
  document.head.innerHTML = '<meta name="theme-color">';
  // Tests set `files` and `value` directly, which a real file input refuses.
  const picker = document.getElementById('filePicker');
  Object.defineProperty(picker, 'files', { writable: true, value: [] });
  Object.defineProperty(picker, 'value', { writable: true, value: '' });

  const clock = fakeClock();
  const createdImages: any[] = [];
  const fetchCalls: Array<{ url: string; init?: any }> = [];
  const uploads: Upload[] = [];
  const copied: string[] = [];

  class FakeXhr {
    upload: any = { onprogress: null, onload: null };
    onload: any = null;
    onerror: any = null;
    onabort: any = null;
    status = 0;
    responseText = '';
    aborted = false;
    url = '';
    open(_method: string, url: string) {
      this.url = url;
    }
    setRequestHeader() {}
    abort() {
      this.aborted = true;
      if (this.onabort) this.onabort();
    }
    send(body: any) {
      const xhr = this;
      const fields = new Map<string, unknown>(body.entries);
      uploads.push({
        name: String(fields.get('name')),
        fields,
        xhr,
        settled: false,
        async respond(status, payload) {
          this.settled = true;
          xhr.status = status;
          xhr.responseText = JSON.stringify(payload);
          if (xhr.upload.onload) xhr.upload.onload({});
          if (xhr.onload) xhr.onload({});
          await settle();
        },
        async fail() {
          this.settled = true;
          if (xhr.onerror) xhr.onerror({});
          await settle();
        },
      });
    }
  }

  const sandbox: Record<string, unknown> = {
    document,
    window: { location: { origin: 'https://example.com' }, addEventListener: () => {} },
    navigator: {
      clipboard: {
        writeText: (text: string) => {
          copied.push(text);
          return Promise.resolve();
        },
      },
    },
    localStorage: { getItem: () => null, setItem: () => {} },
    prompt: () => '',
    fetch: (url: string, init?: any) => {
      fetchCalls.push({ url, init });
      return Promise.resolve(fetchImpl(url, init));
    },
    XMLHttpRequest: FakeXhr,
    crypto: opts.crypto ?? globalThis.crypto,
    Image: function () {
      const img: any = {};
      createdImages.push(img);
      return img;
    },
    URL: { createObjectURL: () => 'blob:fake', revokeObjectURL: () => {} },
    URLSearchParams: globalThis.URLSearchParams,
    FormData: function (this: any) {
      this.entries = [] as Array<[string, unknown]>;
      this.append = (k: string, v: unknown) => this.entries.push([k, v]);
    },
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
  };

  const names = Object.keys(sandbox);
  const fn = new Function(...names, stripScriptTag(buildAdminScript('/_admin')));
  fn(...names.map((k) => sandbox[k]));

  const $ = (selector: string): any => document.querySelector(selector);
  const fire = (target: any, type: string, props: object = {}) =>
    target.dispatchEvent(
      Object.assign(new page.Event(type, { bubbles: true, cancelable: true }), props),
    );
  return {
    document,
    $,
    $$: (selector: string): any[] => [...document.querySelectorAll(selector)],
    text: (id: string): string => document.getElementById(id).textContent,
    fire,
    type(input: any, value: string) {
      input.value = value;
      fire(input, 'input');
    },
    clock,
    createdImages,
    fetchCalls,
    uploads,
    copied,
  };
}

type Harness = ReturnType<typeof runAdmin>;

const STATS = { total: 0, totalBytes: 0, latestCreatedAt: null, avgSize: 0 };

const listOf = (items: unknown[]) => (url: string) => {
  if (url.includes('/api/stats')) return reply(200, STATS);
  if (url.includes('/api/images')) return reply(200, { items, cursor: null });
  return reply(404, {});
};

async function addFiles(h: Harness, names: string[], type = 'image/jpeg') {
  const read = h.createdImages.length;
  const picker = h.$('#filePicker');
  picker.files = names.map((name) => ({ name, type }));
  h.fire(picker, 'change');
  // Photos are read one after another.
  for (let i = read; ; i++) {
    await settle();
    const img = h.createdImages[i];
    if (!img) break;
    img.naturalWidth = 800;
    img.naturalHeight = 600;
    img.onload();
  }
}

const queueTiles = (h: Harness) =>
  h.$$('.queue-item').map((tile: any) => ({
    tile,
    name: tile.dataset.name,
    badge: tile.querySelector('.status-badge').textContent || 'Queued',
    pick: tile.querySelector('.pick'),
    remove: tile.querySelector('.remove'),
    error: tile.querySelector('.error-text').textContent,
  }));
const queueField = (h: Harness, name: string) => h.$(`#queueFields [data-field=${name}]`);
const editorField = (h: Harness, name: string) => h.$(`#editorFields [data-field=${name}]`);

async function finishUploads(h: Harness) {
  for (let i = 0; i < 20; i++) {
    const u = h.uploads.find((x) => !x.settled);
    if (!u) return;
    await u.respond(200, { ok: true, image: { id: 'id-' + u.name } });
    await h.clock.advance(0);
  }
}

describe('admin upload queue', () => {
  it('keeps the uploading row and uploads every other file once', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg', 'c.jpg']);
    h.$('#startUpload').click();
    await settle();

    const uploading = queueTiles(h)[0];
    expect(uploading.badge).toBe('Uploading');
    expect(uploading.remove.hidden).toBe(true);
    await finishUploads(h);

    expect(h.uploads.map((u) => u.name)).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(queueTiles(h)).toEqual([]);
    expect(h.text('uploadStatus')).toBe('3 photos uploaded');
  });

  it('removing a queued file mid-run does not mark another file Done', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg', 'c.jpg']);
    h.$('#startUpload').click();
    await settle();

    queueTiles(h)[1].remove.click();
    await h.uploads[0].respond(500, { error: 'boom' });
    await h.clock.advance(10000);
    await h.uploads[1].respond(500, { error: 'boom' });
    await h.clock.advance(10000);
    await h.uploads[2].respond(500, { error: 'boom' });
    await finishUploads(h);

    expect(h.uploads.map((u) => u.name)).toEqual(['a.jpg', 'a.jpg', 'a.jpg', 'c.jpg']);
    expect(queueTiles(h).map((r: any) => [r.name, r.badge])).toEqual([['a.jpg', 'Error']]);
  });

  it('Clear all mid-run keeps the in-flight upload, and files added afterwards wait', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    h.$('#startUpload').click();
    await settle();

    h.$('#clearQueue').click();
    await addFiles(h, ['x.jpg']);
    await finishUploads(h);

    expect(h.uploads.map((u) => u.name)).toEqual(['a.jpg']);
    expect(queueTiles(h).map((t) => [t.name, t.badge])).toEqual([['x.jpg', 'Queued']]);
    expect(h.text('uploadStatus')).toBe('1 photo uploaded');
  });

  it('ignores a second Upload click while a run is in progress', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg']);
    const start = h.$('#startUpload');
    start.click();
    await settle();
    start.click();
    await settle();

    expect(h.uploads.filter((u) => !u.settled)).toHaveLength(1);
    expect(start.disabled).toBe(true);
    await finishUploads(h);
    expect(h.uploads.map((u) => u.name)).toEqual(['a.jpg', 'b.jpg']);
    expect(queueTiles(h)).toEqual([]);
    expect(start.disabled).toBe(true);
  });

  it('holds photos added during a run, without the details of that run', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg']);
    h.type(queueField(h, 'location'), 'Delhi');
    h.$('#startUpload').click();
    await settle();
    await addFiles(h, ['c.jpg']);
    expect(h.text('uploadCount')).toBe('0 / 2');
    expect(h.text('queueTarget')).toBe('1 photo for the next upload');
    expect(queueField(h, 'location').value).toBe('');

    h.type(queueField(h, 'location'), 'Lis');
    await finishUploads(h);
    expect(h.uploads.map((u) => u.fields.get('location'))).toEqual(['DELHI', 'DELHI']);
    expect(queueField(h, 'location').value).toBe('Lis');

    h.type(queueField(h, 'location'), 'Lisbon');
    h.$('#startUpload').click();
    await settle();
    expect(h.uploads[2].fields.get('location')).toBe('LISBON');
  });

  it('gives the details to photos that are still being read', async () => {
    const h = runAdmin(listOf([]));
    const picker = h.$('#filePicker');
    picker.files = ['a.jpg', 'b.jpg', 'c.jpg'].map((name) => ({ name, type: 'image/jpeg' }));
    h.fire(picker, 'change');
    await settle();
    expect(h.text('queueTarget')).toBe('All 3 photos');
    h.type(queueField(h, 'location'), 'Delhi');
    queueTiles(h)[0].pick.click();
    expect(h.text('startUpload')).toBe('Upload all 3');
    h.type(queueField(h, 'location'), 'Udupi');
    h.$('#startUpload').click();
    await settle();
    expect(h.uploads).toHaveLength(0);

    for (let i = 0; i < 3; i++) {
      Object.assign(h.createdImages[i], { naturalWidth: 800, naturalHeight: 600 }).onload();
      await settle();
    }
    await finishUploads(h);
    expect(h.uploads.map((u) => [u.fields.get('location'), u.fields.get('width')])).toEqual([
      ['UDUPI', '800'],
      ['DELHI', '800'],
      ['DELHI', '800'],
    ]);
  });

  it('makes the fields read-only once every photo is on its way', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    const inputs = h.$$('#queueFields input');
    expect(inputs.map((i) => i.readOnly)).toEqual([false, false, false, false]);
    h.$('#startUpload').click();
    await settle();
    expect(inputs.map((i) => i.readOnly)).toEqual([true, true, true, true]);
    expect(h.$('#queueFields .cans button').disabled).toBe(true);
  });

  it('trims and uppercases typed metadata before upload', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    h.type(queueField(h, 'location'), '  Lisbon ');
    h.$('#startUpload').click();
    await settle();

    expect(h.uploads[0].fields.get('location')).toBe('LISBON');
  });

  it('gives the details to every photo, or only to the picked ones', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg', 'c.jpg']);
    expect(h.text('queueTarget')).toBe('All 3 photos');
    h.type(queueField(h, 'year'), '2026');
    h.type(queueField(h, 'location'), 'Delhi');

    queueTiles(h)[1].pick.click();
    expect(h.text('queueTarget')).toBe('1 photo picked');
    h.type(queueField(h, 'location'), 'Udupi');
    h.$('#selectAll').click();
    expect(queueField(h, 'location').value).toBe('');
    expect(queueField(h, 'location').placeholder).toBe('Several');
    expect(queueField(h, 'year').value).toBe('2026');

    h.$('#startUpload').click();
    await settle();
    await finishUploads(h);
    expect(h.uploads.map((u) => [u.fields.get('location'), u.fields.get('year')])).toEqual([
      ['DELHI', '2026'],
      ['UDUPI', '2026'],
      ['DELHI', '2026'],
    ]);
  });

  it('gives a photo added later the details the others share', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    h.type(queueField(h, 'location'), 'Delhi');
    await addFiles(h, ['b.jpg']);
    h.$('#startUpload').click();
    await settle();
    await finishUploads(h);
    expect(h.uploads[1].fields.get('location')).toBe('DELHI');
  });

  it('stores the full film name when a roll is tapped, and still takes any typed film', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    const cans = h.$$('#queueFields .cans button');
    const pressed = () => cans.filter((c) => c.getAttribute('aria-pressed') === 'true');
    const stored = cans.map((can) => {
      can.click();
      expect(pressed()).toEqual([can]);
      return queueField(h, 'filmStock').value;
    });
    expect(stored).toEqual([
      'KODAK COLORPLUS 200',
      'KODAK ULTRAMAX 400',
      'KODAK GOLD 200',
      'PANCHROME VISION3 250D',
      'KOSMO FOTO AGENT SHADOW 400',
    ]);

    h.type(queueField(h, 'filmStock'), 'Ilford HP5');
    expect(pressed()).toEqual([]);
    h.$('#startUpload').click();
    await settle();
    expect(h.uploads[0].fields.get('filmStock')).toBe('ILFORD HP5');
  });

  it('skips files that are not photos and names them', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['notes.pdf'], 'application/pdf');
    expect(queueTiles(h)).toEqual([]);
    expect(h.text('uploadStatus')).toContain('Skipped notes.pdf');
  });

  it('takes photos dropped anywhere on the page', async () => {
    const h = runAdmin(listOf([]));
    const files = [{ name: 'a.jpg', type: 'image/jpeg' }];
    h.fire(h.document.body, 'drop', { dataTransfer: { files, types: ['Files'] } });
    await settle();
    h.createdImages[0].onload();
    await settle();
    expect(queueTiles(h).map((t) => t.name)).toEqual(['a.jpg']);
    const text = { dataTransfer: { files: [], types: ['text/plain'] } };
    expect(h.fire(h.$('#searchInput'), 'drop', text)).toBe(true);
  });

  it('reloads the archive after a run, so new photos show up', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    const lists = () => h.fetchCalls.filter((c) => c.url.startsWith('/api/images')).length;
    const before = lists();
    h.$('#startUpload').click();
    await settle();
    await finishUploads(h);
    expect(lists()).toBe(before + 1);
  });

  it('shows the server message for a rejected upload and falls back to a generic one', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg']);
    h.$('#startUpload').click();
    await settle();
    await h.uploads[0].respond(400, { error: 'Location is too long.' });
    await h.clock.advance(0);
    await h.uploads[1].respond(400, {});
    await h.clock.advance(0);

    const messages = queueTiles(h).map((t) => t.error);
    expect(messages[0]).toBe('Location is too long.');
    expect(messages[1]).toContain('isn’t a supported photo');
  });

  it('limits the upload inputs to the metadata field lengths', async () => {
    const h = runAdmin(listOf([]));
    for (const input of h.$$('#queueFields input')) {
      const name = input.dataset.field as 'location';
      expect(input.maxLength).toBe(META_FIELDS[name].maxLength);
    }
    expect(h.$$('#queueFields input')).toHaveLength(4);
  });

  it('leaves a finished file out of later edits until the run ends', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg']);
    queueTiles(h)[0].pick.click();
    h.$('#startUpload').click();
    await settle();
    await h.uploads[0].respond(200, { ok: true, image: { id: 'id-a' } });
    await h.clock.advance(0);

    expect(h.$$('#queueFields input').map((i) => i.readOnly)).toEqual([true, true, true, true]);
  });

  it("keeps focus on a waiting file's Remove button while another upload finishes", async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg', 'c.jpg']);
    h.$('#startUpload').click();
    await settle();

    const { remove } = queueTiles(h)[2];
    remove.focus();
    await h.uploads[0].respond(200, { ok: true, image: { id: 'id-a' } });
    await h.clock.advance(0);

    expect(h.document.activeElement).toBe(remove);
    expect(queueTiles(h)[2].remove).toBe(remove);
  });

  it('keeps focus and the typed text in a field while an upload finishes', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    h.$('#startUpload').click();
    await settle();
    await addFiles(h, ['b.jpg']);

    const location = queueField(h, 'location');
    location.focus();
    h.type(location, 'Lis');
    await h.uploads[0].respond(200, { ok: true, image: { id: 'id-a' } });

    expect(h.document.activeElement).toBe(location);
    expect(location.value).toBe('Lis');
  });

  it('disables Upload while the queue is empty', async () => {
    const h = runAdmin(listOf([]));
    const start = h.$('#startUpload');
    expect(start.disabled).toBe(true);

    await addFiles(h, ['a.jpg']);
    expect(start.disabled).toBe(false);

    h.$('#clearQueue').click();
    expect(start.disabled).toBe(true);
  });

  it('sends a per-file uploadId and reuses it when retrying a dropped connection', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg', 'b.jpg']);
    h.$('#startUpload').click();
    await settle();

    await h.uploads[0].fail();
    await h.clock.advance(10000);
    await finishUploads(h);

    const ids = h.uploads.map((u) => [u.name, u.fields.get('uploadId')]);
    expect(ids.map((x) => x[0])).toEqual(['a.jpg', 'a.jpg', 'b.jpg']);
    expect(ids[0][1]).toMatch(UUID_V4);
    expect(ids[1][1]).toBe(ids[0][1]);
    expect(ids[2][1]).toMatch(UUID_V4);
    expect(ids[2][1]).not.toBe(ids[0][1]);
    expect(h.text('uploadStatus')).toBe('2 photos uploaded');
  });

  it('builds a v4 uploadId from getRandomValues when randomUUID is missing', async () => {
    const h = runAdmin(listOf([]), {
      crypto: {
        getRandomValues: (a: Uint8Array<ArrayBuffer>) => globalThis.crypto.getRandomValues(a),
      },
    });
    await addFiles(h, ['a.jpg']);
    h.$('#startUpload').click();
    await settle();
    expect(h.uploads[0].fields.get('uploadId')).toMatch(UUID_V4);
  });

  it('retries a 5xx three times, keeps the failed file and its details, and retries on the next click', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    h.type(queueField(h, 'cameraBody'), 'Leica');
    h.$('#startUpload').click();
    await settle();

    for (let i = 0; i < 3; i++) {
      await h.uploads[i].respond(500, { ok: false, error: 'boom' });
      await h.clock.advance(10000);
    }

    expect(h.uploads).toHaveLength(3);
    expect(h.uploads[0].fields.get('alt')).toBe('Film photograph: Leica');
    const rows = queueTiles(h);
    expect(rows.map((r: any) => r.badge)).toEqual(['Error']);
    expect(queueField(h, 'cameraBody').value).toBe('Leica');
    const err = rows[0].error;
    expect(err).not.toContain('boom');
    expect(err).toContain('Press Upload to try again');

    h.$('#startUpload').click();
    await settle();
    expect(h.uploads).toHaveLength(4);
  });

  it('shows the server message for a 409 and does not retry it', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    h.$('#startUpload').click();
    await settle();

    await h.uploads[0].respond(409, { error: 'The archive is full. Delete photos to make room.' });
    await h.clock.advance(10000);

    expect(h.uploads).toHaveLength(1);
    expect(h.text('uploadCount')).toBe('1 / 1');
    expect(queueTiles(h)[0].error).toBe('The archive is full. Delete photos to make room.');
  });

  it('aborts and retries an upload with no progress for 30 seconds', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    h.$('#startUpload').click();
    await settle();

    const xhr = h.uploads[0].xhr;
    expect(xhr).toBeTruthy();
    await h.clock.advance(29000);
    xhr.upload.onprogress({ lengthComputable: true, loaded: 50, total: 100 });
    await h.clock.advance(29000);
    expect(xhr.aborted).toBe(false);
    expect(h.$('#uploadFill').style.transform).toBe('scaleX(0.5)');
    await h.clock.advance(2000);
    expect(xhr.aborted).toBe(true);
    await h.clock.advance(10000);
    expect(h.uploads).toHaveLength(2);
    expect(h.uploads[1].fields.get('uploadId')).toBe(h.uploads[0].fields.get('uploadId'));
  });

  it('waits 60 seconds for a response after the body is sent', async () => {
    const h = runAdmin(listOf([]));
    await addFiles(h, ['a.jpg']);
    h.$('#startUpload').click();
    await settle();

    const xhr = h.uploads[0].xhr;
    xhr.upload.onload({});
    await h.clock.advance(59000);
    expect(xhr.aborted).toBe(false);
    await h.clock.advance(2000);
    expect(xhr.aborted).toBe(true);
  });
});

const PHOTOS = [
  { id: 'A', name: 'a.jpg', size: 1024, createdAt: '2024-01-01T00:00:00.000Z' },
  { id: 'B', name: 'b.jpg', size: 1024, createdAt: '2024-01-01T00:00:00.000Z' },
];

const frame = (h: Harness, id: string) => h.$(`#manageBody [data-id=${id}]`);
const openPhoto = (h: Harness) => (h.$('#editor').open ? h.$('#editorPhoto').alt : null);
const deletePhoto = (h: Harness, id: string) => {
  frame(h, id).click();
  h.$('#editorDelete').click();
  h.$('#editorConfirmDelete').click();
};
const search = async (h: Harness, text: string) => {
  h.type(h.$('#searchInput'), text);
  await h.clock.advance(300);
};

describe('admin archive', () => {
  it('groups photos by roll, newest roll first, whatever the spelling of the film', async () => {
    const film = (id: string, filmStock?: string) => ({ id, name: id + '.jpg', filmStock });
    const h = runAdmin(
      listOf([
        film('a', 'KOSMO GOTO AGENT SHADOW 400'),
        film('b', 'KODAK GOLD 200'),
        film('c', 'KOSMO FOTO SHADOW AGENT 400'),
        film('d', 'ILFORD HP5'),
        film('e'),
      ]),
    );
    await settle();
    const rolls = h
      .$$('#manageBody .roll')
      .map((roll) => [
        roll.querySelector('h2').textContent,
        [...roll.querySelectorAll('.manage-frame')].map((f: any) => f.dataset.id).join(),
      ]);
    expect(rolls).toEqual([
      ['Agent Shadow', 'a,c'],
      ['Gold', 'b'],
      ['Ilford HP5', 'd'],
      ['Loose frames', 'e'],
    ]);
  });

  it('shows stored text as text, never as markup', async () => {
    const evil = '<img src=x onerror=alert(1)>';
    const h = runAdmin(
      listOf([{ id: 'A', name: evil, location: evil, filmStock: evil, cameraBody: evil }]),
    );
    await settle();
    frame(h, 'A').click();
    expect(h.document.querySelectorAll('[onerror]')).toHaveLength(0);
    expect(editorField(h, 'cameraBody').value).toBe(evil);
  });

  it('shows only one roll when its canister is pressed, and all of them when it is pressed again', async () => {
    const h = runAdmin(listOf(PHOTOS));
    await settle();
    const can = h.$('#rollFilter [data-match=ULTRAMAX]');
    const lastList = () => h.fetchCalls.filter((c) => c.url.startsWith('/api/images')).at(-1)!.url;
    can.click();
    await settle();
    expect(lastList()).toContain('q=ULTRAMAX');
    expect(can.getAttribute('aria-pressed')).toBe('true');
    can.click();
    await settle();
    expect(lastList()).not.toContain('q=');
    expect(can.getAttribute('aria-pressed')).toBe('false');
  });

  it('turns pages with the cursors and hides the pager when one page is all there is', async () => {
    const h = runAdmin((url) => {
      if (!url.startsWith('/api/images')) return listOf([])(url);
      const second = url.includes('cursor=c2');
      return reply(200, { items: [PHOTOS[second ? 1 : 0]], cursor: second ? null : 'c2' });
    });
    await settle();
    expect(h.$('#pager').hidden).toBe(false);
    expect(h.$('#prevPage').disabled).toBe(true);
    h.$('#nextPage').click();
    await settle();
    expect(frame(h, 'B')).not.toBeNull();
    expect(h.text('pageInfo')).toBe('Page 2');
    expect(h.$('#nextPage').disabled).toBe(true);
    h.$('#prevPage').click();
    await settle();
    expect(frame(h, 'A')).not.toBeNull();

    const single = runAdmin(listOf(PHOTOS));
    await settle();
    expect(single.$('#pager').hidden).toBe(true);
  });

  it('copies the link to the original', async () => {
    const h = runAdmin(listOf(PHOTOS));
    await settle();
    frame(h, 'A').click();
    h.$('#editorCopy').click();
    await settle();
    expect(h.copied).toEqual(['https://example.com/media/A']);
    expect(h.text('editorError')).toBe('Link copied');
  });

  it('saves the edited details and leaves an untouched film spelling alone', async () => {
    const item = { ...PHOTOS[0], filmStock: 'KOSMO GOTO AGENT SHADOW 400' };
    const h = runAdmin((url, init) => {
      if (url.includes('/update'))
        return reply(200, { ok: true, image: { ...item, ...JSON.parse(init.body) } });
      return listOf([item])(url);
    });
    await settle();
    frame(h, 'A').click();
    expect(h.$('#editor').dataset.tone).toBe('shadow');
    h.type(editorField(h, 'location'), ' Noida ');
    h.$('#editorSave').click();
    await settle();

    const sent = JSON.parse(h.fetchCalls.find((c) => c.url.endsWith('/update'))!.init.body);
    expect(sent).toMatchObject({
      id: 'A',
      location: 'NOIDA',
      filmStock: 'KOSMO GOTO AGENT SHADOW 400',
    });
    expect(openPhoto(h)).toBeNull();
    expect(frame(h, 'A').querySelector('.manage-title').textContent).toBe('Noida');
    expect(h.document.activeElement).toBe(frame(h, 'A'));
  });

  it('takes on the colour of the roll that is tapped', async () => {
    const h = runAdmin(listOf(PHOTOS));
    await settle();
    frame(h, 'A').click();
    for (const [i, can] of h.$$('#editorFields .cans button').entries()) {
      can.click();
      expect(h.$('#editor').dataset.tone).toBe(STOCKS[i].tone);
    }
  });

  it('asks before it deletes', async () => {
    const h = runAdmin(listOf(PHOTOS));
    await settle();
    frame(h, 'A').click();
    h.$('#editorDelete').click();
    expect(h.$('#editorConfirm').hidden).toBe(false);
    h.$('#editorKeep').click();
    await settle();
    expect(h.$('#editorConfirm').hidden).toBe(true);
    expect(h.fetchCalls.some((c) => c.url.includes('/delete'))).toBe(false);
  });

  it('keeps an open editor and its draft when another photo is deleted', async () => {
    const deletion = deferred<unknown>();
    const h = runAdmin((url) => (url.includes('/delete') ? deletion.promise : listOf(PHOTOS)(url)));
    await settle();

    deletePhoto(h, 'A');
    h.$('#editorClose').click();
    frame(h, 'B').click();
    h.type(editorField(h, 'cameraBody'), 'Nikon');
    deletion.resolve(reply(200, { ok: true }));
    await settle();

    expect(frame(h, 'A')).toBeNull();
    expect(openPhoto(h)).toBe('b.jpg');
    expect(editorField(h, 'cameraBody').value).toBe('Nikon');
  });

  it('keeps the photo and says so when the delete answers 503', async () => {
    const h = runAdmin((url) => {
      if (url.includes('/delete')) return reply(503, { error: 'Index unavailable' });
      return listOf(PHOTOS)(url);
    });
    await settle();

    deletePhoto(h, 'A');
    await settle();
    await h.clock.advance(5000);

    expect(frame(h, 'A')).not.toBeNull();
    expect(h.$('#editorDelete').disabled).toBe(false);
    expect(h.text('editorError')).toContain('Couldn’t delete this photo');
  });

  it('keeps the draft of photo B when the save of photo A finishes', async () => {
    const save = deferred<unknown>();
    const h = runAdmin((url) => {
      if (url.includes('/update')) return save.promise;
      return listOf(PHOTOS)(url);
    });
    await settle();

    frame(h, 'A').click();
    h.$('#editorSave').click();
    h.$('#editorClose').click();
    frame(h, 'B').click();
    h.type(editorField(h, 'filmStock'), 'Kodak');
    save.resolve(reply(200, { ok: true, image: { ...PHOTOS[0], location: 'FAROE' } }));
    await settle();

    expect(frame(h, 'A').querySelector('.manage-title').textContent).toBe('Faroe');
    expect(openPhoto(h)).toBe('b.jpg');
    expect(editorField(h, 'filmStock').value).toBe('Kodak');
  });

  it('keeps the typed details when a save fails after the editor was closed', async () => {
    const save = deferred<unknown>();
    const h = runAdmin((url) => (url.includes('/update') ? save.promise : listOf(PHOTOS)(url)));
    await settle();
    frame(h, 'A').click();
    h.type(editorField(h, 'location'), 'Delhi');
    h.$('#editorSave').click();
    h.$('#editorClose').click();
    save.resolve(reply(400, {}));
    await settle();

    expect(h.text('notice')).toContain('Couldn’t save');
    frame(h, 'A').click();
    expect(editorField(h, 'location').value).toBe('Delhi');
    expect(h.$('#editorSave').disabled).toBe(false);
  });

  it('names the photo when its save fails behind another open editor, and keeps the message', async () => {
    const save = deferred<unknown>();
    const h = runAdmin((url) => (url.includes('/update') ? save.promise : listOf(PHOTOS)(url)));
    await settle();
    frame(h, 'A').click();
    h.$('#editorSave').click();
    h.$('#editorClose').click();
    frame(h, 'B').click();
    save.resolve(reply(400, {}));
    await settle();
    expect(h.text('editorError')).toContain('a.jpg: Couldn’t save');
    h.$('#editorClose').click();
    await h.clock.advance(60_000);
    expect(h.text('notice')).toContain('a.jpg: Couldn’t save');
  });

  it('reloads a list that was requested before a save, since it may hold the old details', async () => {
    let slow: ReturnType<typeof deferred<unknown>> | null = null;
    const lists: string[] = [];
    const h = runAdmin((url) => {
      if (url.includes('/update'))
        return reply(200, { ok: true, image: { ...PHOTOS[0], location: 'FAROE' } });
      if (!url.startsWith('/api/images')) return listOf(PHOTOS)(url);
      lists.push(url);
      return slow && lists.length === 2 ? slow.promise : listOf(PHOTOS)(url);
    });
    await settle();
    slow = deferred<unknown>();
    h.type(h.$('#searchInput'), 'x');
    await h.clock.advance(200);
    frame(h, 'A').click();
    h.$('#editorSave').click();
    await settle();
    expect(lists).toHaveLength(3);
  });

  it('reloads the page being turned to when an upload ends in between', async () => {
    const pages: string[] = [];
    let held: ReturnType<typeof deferred<unknown>> | null = null;
    const h = runAdmin((url) => {
      if (!url.startsWith('/api/images')) return listOf([])(url);
      pages.push(new URL(url, 'https://example.com').searchParams.get('cursor') ?? 'first');
      if (pages.length === 2) return (held = deferred<unknown>()).promise;
      return reply(200, { items: PHOTOS, cursor: 'second' });
    });
    await settle();
    await addFiles(h, ['a.jpg']);
    h.$('#startUpload').click();
    await settle();
    h.$('#nextPage').click();
    await finishUploads(h);
    expect(held).not.toBeNull();
    expect(pages).toEqual(['first', 'second', 'second']);
  });

  it('opens the editor with one click after its photo left and came back', async () => {
    const h = runAdmin((url) => {
      if (url.includes('q=zzz')) return reply(200, { items: [], cursor: null });
      return listOf(PHOTOS)(url);
    });
    await settle();

    frame(h, 'B').click();
    h.type(editorField(h, 'location'), 'dropped');
    h.$('#editorClose').click();
    await search(h, 'zzz');
    expect(frame(h, 'B')).toBeNull();
    await search(h, '');

    frame(h, 'B').click();
    expect(openPhoto(h)).toBe('b.jpg');
    expect(editorField(h, 'location').value).toBe('');
  });

  it('loads admin lists with cache: no-store', async () => {
    const h = runAdmin(listOf([]));
    await settle();
    const manageLists = h.fetchCalls.filter((c) => c.url.startsWith('/api/images')).length;
    h.$('#backfillPlaceholders').click();
    await settle();

    const lists = h.fetchCalls.filter((c) => c.url.startsWith('/api/images'));
    expect(manageLists).toBeGreaterThan(0);
    expect(lists.length).toBeGreaterThan(manageLists);
    for (const c of lists) expect(c.init?.cache).toBe('no-store');
  });

  it('shows the size of the archive, or says that it did not load', async () => {
    const stats = { total: 2, totalBytes: 3 * 1024 * 1024, latestCreatedAt: null, avgSize: 1 };
    const h = runAdmin((url) =>
      url.includes('/api/stats') ? reply(200, stats) : listOf(PHOTOS)(url),
    );
    await settle();
    expect(h.text('stats')).toBe('2 photos, 3.0 MB');

    const failed = runAdmin((url) =>
      url.includes('/api/stats') ? reply(500, {}) : listOf([])(url),
    );
    await failed.clock.advance(10_000);
    expect(failed.text('stats')).toContain('Couldn’t load');
  });

  it('starts the stats request without waiting for the first list', async () => {
    const h = runAdmin((url) => {
      if (url.includes('/api/stats')) return reply(200, STATS);
      return new Promise(() => {});
    });
    await settle();
    expect(h.fetchCalls.some((c) => c.url === '/_admin/api/stats')).toBe(true);
  });

  it('falls back to the original image once when the thumbnail keeps failing', async () => {
    const h = runAdmin(listOf([PHOTOS[0]]));
    await settle();
    const thumb = frame(h, 'A').querySelector('img');
    expect(thumb.getAttribute('src').indexOf('/img/')).toBe(0);
    thumb.onerror();

    expect(thumb.getAttribute('src')).toBe('/media/A');
    expect(thumb.hasAttribute('srcset')).toBe(false);
    expect(thumb.onerror).toBeNull();
  });

  it('tells a search miss apart from an empty archive', async () => {
    const h = runAdmin(listOf([]));
    await settle();
    expect(h.text('manageEmpty')).toContain('No photos yet');
    await search(h, 'faroe');
    expect(h.text('manageEmpty')).toContain('No photos match “faroe”');
  });

  it('reports a failed load instead of an empty archive, and loads again on request', async () => {
    let up = false;
    const h = runAdmin((url) => {
      if (url.includes('/api/stats')) return reply(200, STATS);
      return up ? reply(200, { items: PHOTOS, cursor: null }) : reply(500, { items: [] });
    });
    await h.clock.advance(10000);
    expect(h.$('#manageError').hidden).toBe(false);
    expect(h.text('manageError')).toContain('Couldn’t load photos');
    expect(h.$('#manageEmpty').hidden).toBe(true);

    up = true;
    h.$('#retryLoad').click();
    await settle();
    expect(h.$('#manageError').hidden).toBe(true);
    expect(frame(h, 'A')).not.toBeNull();
  });

  it('removes the photo when a retried delete finds it already gone', async () => {
    let deletes = 0;
    const h = runAdmin((url) => {
      if (url.includes('/delete')) return ++deletes === 1 ? reply(503, {}) : reply(404, {});
      return listOf(PHOTOS)(url);
    });
    await settle();

    deletePhoto(h, 'A');
    await h.clock.advance(2000);

    expect(deletes).toBe(2);
    expect(frame(h, 'A')).toBeNull();
    expect(openPhoto(h)).toBeNull();
    expect(h.text('notice')).toBe('Deleted');
    expect(h.document.activeElement).toBe(frame(h, 'B'));
  });
});

describe('admin backfill', () => {
  const needColor = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'p' + i + '.jpg' }));

  function backfillHarness(
    items: unknown[],
    thumb: (url: string) => unknown = () => ({
      ok: true,
      status: 200,
      blob: () => Promise.resolve({}),
    }),
  ) {
    const h = runAdmin((url, init) => {
      if (url.startsWith('/img/')) return thumb(url);
      if (url.includes('/update')) return reply(200, { ok: true, image: JSON.parse(init.body) });
      return listOf(items)(url);
    });
    const loaded = new Set<any>();
    const decodeImages = async () => {
      for (let i = 0; i < 20; i++) {
        const fresh = h.createdImages.filter((img) => !loaded.has(img) && img.onload);
        if (!fresh.length) return;
        for (const img of fresh) {
          loaded.add(img);
          img.onload();
        }
        await settle();
      }
    };
    return { h, decodeImages };
  }

  it('fetches three thumbnails at a time and reports how many photos got a color', async () => {
    const items = [...needColor(5), { id: 'done', name: 'done.jpg', placeholder: '#123' }];
    const { h, decodeImages } = backfillHarness(items, (url) =>
      url.includes('/p3')
        ? reply(404, {})
        : { ok: true, status: 200, blob: () => Promise.resolve({}) },
    );
    await settle();
    h.$('#backfillPlaceholders').click();
    await settle();

    expect(h.fetchCalls.filter((c) => c.url.startsWith('/img/'))).toHaveLength(3);
    await decodeImages();

    expect(h.fetchCalls.filter((c) => c.url.startsWith('/img/'))).toHaveLength(5);
    expect(h.fetchCalls.filter((c) => c.url.endsWith('/update'))).toHaveLength(4);
    expect(h.text('notice')).toBe('Added colors to 4 of 5 photos.');
    expect(h.text('backfillPlaceholders')).toBe('Add missing colors');
  });

  it('shows Stopping while stopping and reports the partial count', async () => {
    const { h, decodeImages } = backfillHarness(needColor(5));
    await settle();
    const btn = h.$('#backfillPlaceholders');
    btn.click();
    await settle();

    btn.click();
    expect(btn.textContent).toBe('Stopping…');
    expect(btn.disabled).toBe(true);
    await decodeImages();

    expect(h.fetchCalls.filter((c) => c.url.startsWith('/img/'))).toHaveLength(3);
    expect(h.text('notice')).toBe('Stopped. Added colors to 3 of 5 photos.');
    expect(btn.textContent).toBe('Add missing colors');
    expect(btn.disabled).toBe(false);
  });
});

describe('admin page', () => {
  const html = buildAdminHTML('/_admin');

  it('asks no other site for anything', () => {
    expect(html).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    expect(html).not.toContain('googleapis');
  });

  it('names every control', () => {
    const h = runAdmin(listOf(PHOTOS));
    const unnamed = h
      .$$('button, a')
      .filter((el) => !el.textContent.trim() && !el.getAttribute('aria-label'));
    expect(unnamed.map((el) => el.outerHTML)).toEqual([]);
  });
});

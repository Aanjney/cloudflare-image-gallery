import { ADMIN_API_PATHS, LIST_LIMITS, PUBLIC_PATHS } from '../../domain/contract';
import { ADMIN_BACKFILL_VARIANT, UPLOAD_WARM_VARIANTS } from '../../domain/imageVariants';
import { ROLL_PHOTOS } from '../gallery/photos';
import { HOUSE_TONE, SPARE_TONES } from '../gallery/stocks';
import { ID, LABEL } from './markup';

/** Uploads create these sizes, so a new photo shows at once. */
const [THUMB_SMALL, THUMB_LARGE, , EDITOR_VARIANT] = UPLOAD_WARM_VARIANTS;

/** Defines `initManage()`, which returns `{ refresh }`. Needs ADMIN, FIELDS, detailsForm and the shared helpers from the composer. */
export function buildAdminManageScript(): string {
  return `  function initManage() {
    const manageBody = byId('${ID.manageBody}');
    const manageEmpty = byId('${ID.manageEmpty}');
    const manageError = byId('${ID.manageError}');
    const pager = byId('${ID.pager}');
    const prevPageBtn = byId('${ID.prevPage}');
    const nextPageBtn = byId('${ID.nextPage}');
    const pageInfo = byId('${ID.pageInfo}');
    const searchInput = byId('${ID.searchInput}');
    const filters = [...byId('${ID.rollFilter}').querySelectorAll('button')];
    const stats = byId('${ID.stats}');
    const backfillBtn = byId('${ID.backfillPlaceholders}');
    const notice = byId('${ID.notice}');
    const editor = byId('${ID.editor}');
    const editorPhoto = byId('${ID.editorPhoto}');
    const editorError = byId('${ID.editorError}');
    const editorActions = byId('${ID.editorActions}');
    const editorConfirm = byId('${ID.editorConfirm}');
    const saveBtn = byId('${ID.editorSave}');
    const deleteBtn = byId('${ID.editorDelete}');
    const confirmBtn = byId('${ID.editorConfirmDelete}');

    const THUMBS = ${JSON.stringify([THUMB_SMALL, THUMB_LARGE])};
    const EDITOR_VARIANT = ${JSON.stringify(EDITOR_VARIANT)};
    const ADMIN_BACKFILL_VARIANT = ${JSON.stringify(ADMIN_BACKFILL_VARIANT)};
    const SPARE_TONES = ${JSON.stringify(SPARE_TONES)};
    const PAGE_SIZE = 60;
    const NOTICE_MS = 3000;
    const MUTATION_RETRY = { attempts: 2, timeoutMs: 15000 };
    const READ_RETRY = { attempts: 2, timeoutMs: 10000 };
    const BACKFILL_WORKERS = 3;
    const DELETE_FAILED = 'Couldn’t delete this photo. Check your connection and try again.';
    const SAVE_GONE = 'This photo was deleted, so your changes weren’t saved.';
    const SAVE_FAILED = 'Couldn’t save your changes. They’re still in the form. Check your connection and press Save again.';

    let manageItems = [];
    let currentCursor = null;
    let nextCursor = null;
    let prevStack = [];
    let editing = null;
    /* Typed details by photo id. They outlive the editor only while a save runs or after it failed. */
    const drafts = {};
    const deleting = new Set();
    const framesById = {};
    let loadSeq = 0;
    let loading = false;
    let searchTimer = null;
    let noticeTimer = null;
    let backfillRunning = false;
    let backfillCancelled = false;

    function originalUrl(id) { return ${JSON.stringify(PUBLIC_PATHS.media)} + id; }
    /* A failed resize falls back to the original, once. */
    function showPhoto(img, id, src, srcset) {
      img.onerror = () => { img.onerror = null; img.removeAttribute('srcset'); img.src = originalUrl(id); };
      if (srcset) img.srcset = srcset;
      img.src = src;
    }
    function postJson(path, body) {
      return fetchWithRetry(ADMIN + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, MUTATION_RETRY)
        .then((r) => r.json().catch(() => ({})).then((data) => ({ ok: r.ok && !!data.ok, status: r.status, data })));
    }
    function fmtDate(iso) {
      return iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    }
    function fmtSize(bytes) {
      if (!bytes) return '';
      return bytes < 1024 * 1024 ? Math.round(bytes / 1024) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }
    function photoCount(n) { return n + ' photo' + (n === 1 ? '' : 's'); }

    function showNotice(text, stays) {
      clearTimeout(noticeTimer);
      notice.textContent = text;
      if (text && !stays) noticeTimer = setTimeout(() => { notice.textContent = ''; }, NOTICE_MS);
    }

    /* ---- The rolls ---- */

    /* Rolls come in the order of their newest photo, so the last upload is at the top. */
    function groupByRoll(items) {
      const rolls = new Map();
      let spares = 0;
      items.forEach((item) => {
        const stock = stockOf(item.filmStock);
        const name = stock ? stock.name : titleCase(String(item.filmStock || '').trim()) || 'Loose frames';
        if (!rolls.has(name)) {
          rolls.set(name, {
            name,
            photo: stock ? stock.photo : ${JSON.stringify(ROLL_PHOTOS.unlabelled)},
            tone: stock ? stock.tone : SPARE_TONES[spares++ % SPARE_TONES.length],
            items: [],
          });
        }
        rolls.get(name).items.push(item);
      });
      return [...rolls.values()];
    }

    function buildFrame(item) {
      const frame = el('button', 'manage-frame');
      frame.type = 'button';
      frame.dataset.id = item.id;
      const ratio = item.width && item.height ? item.width / item.height : 1.5;
      frame.style.setProperty('--ar', ratio.toFixed(4));
      if (item.placeholder) frame.style.setProperty('--ph', item.placeholder);
      const caption = captionOf(item);
      frame.setAttribute('aria-label', 'Edit ' + ([caption, item.name].filter(Boolean).join(', ') || 'photo'));
      const shot = el('span', 'manage-thumb');
      const img = el('img');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = item.name || 'Photo';
      img.sizes = Math.round(ratio * 150) + 'px';
      showPhoto(img, item.id, imageUrl(item.id, THUMBS[1]), THUMBS.map((v) => imageUrl(item.id, v) + ' ' + v.width + 'w').join(', '));
      shot.append(img);
      frame.append(shot, el('span', 'manage-title', caption));
      frame.addEventListener('click', () => openEditor(item));
      framesById[item.id] = frame;
      return frame;
    }

    function buildRoll(roll) {
      const section = el('section', 'roll');
      section.dataset.tone = roll.tone;
      const head = el('div', 'roll-head');
      head.append(canPhoto(roll.photo), el('h2', '', roll.name));
      const wall = el('div', 'wall');
      wall.append(...roll.items.map(buildFrame));
      section.append(head, wall);
      return section;
    }

    function fillSuggestions() {
      ['cameraBody', 'location'].forEach((name) => {
        const id = 'known-' + name;
        let list = byId(id);
        if (!list) {
          list = el('datalist');
          list.id = id;
          document.body.append(list);
        }
        const known = new Set([...list.children].map((option) => option.value));
        manageItems.forEach((item) => {
          if (!item[name] || known.has(item[name])) return;
          known.add(item[name]);
          const option = el('option');
          option.value = item[name];
          list.append(option);
        });
      });
    }

    function renderManage() {
      const focusedId = manageBody.contains(document.activeElement) && document.activeElement.dataset.id;
      Object.keys(framesById).forEach((id) => { delete framesById[id]; });
      manageBody.replaceChildren(...groupByRoll(manageItems).map(buildRoll));
      if (focusedId) focusFrame(focusedId);
      pager.hidden = !prevStack.length && !nextCursor;
      pageInfo.textContent = 'Page ' + (prevStack.length + 1);
      manageEmpty.hidden = manageItems.length > 0;
      manageEmpty.textContent = searchInput.value
        ? 'No photos match “' + searchInput.value + '”.'
        : 'No photos yet. The first roll you load shows up here.';
      fillSuggestions();
    }
    function focusFrame(id) { if (framesById[id]) framesById[id].focus({ preventScroll: true }); }

    /* ---- The editor ---- */

    const details = detailsForm(byId('${ID.editorFields}'), (name, value) => {
      drafts[editing.id][name] = value;
      if (name === 'filmStock') setEditorTone();
    });
    function setEditorTone() {
      const stock = stockOf(drafts[editing.id].filmStock);
      editor.dataset.tone = stock ? stock.tone : '${HOUSE_TONE}';
    }
    function paintEditor() {
      const draft = drafts[editing.id];
      const busy = draft.saving || deleting.has(editing.id);
      details.show(draft, busy);
      saveBtn.disabled = deleteBtn.disabled = confirmBtn.disabled = busy;
      saveBtn.textContent = draft.saving ? 'Saving…' : 'Save';
      confirmBtn.textContent = deleting.has(editing.id) ? 'Deleting…' : 'Delete';
      setEditorTone();
    }
    function askDelete(asking) {
      editorConfirm.hidden = !asking;
      editorActions.hidden = asking;
    }
    function openEditor(item) {
      editing = item;
      if (!drafts[item.id]) {
        const draft = drafts[item.id] = { saving: false };
        FIELDS.forEach(({ name }) => { draft[name] = item[name] || ''; });
      }
      const ratio = item.width && item.height ? item.width / item.height : 1.5;
      editor.style.setProperty('--ar', ratio.toFixed(4));
      editor.style.setProperty('--ph', item.placeholder || '#222');
      editorPhoto.alt = item.alt || item.name || 'Photo';
      /* The small photo is already here, so it stands in while the large one loads. */
      const thumb = framesById[item.id] && framesById[item.id].querySelector('img');
      editorPhoto.style.backgroundImage = thumb && thumb.currentSrc ? 'url("' + thumb.currentSrc + '")' : '';
      editorPhoto.removeAttribute('src');
      showPhoto(editorPhoto, item.id, imageUrl(item.id, EDITOR_VARIANT));
      byId('${ID.editorFile}').textContent = [item.name, fmtSize(item.size), fmtDate(item.createdAt)].filter(Boolean).join(', ');
      editorError.textContent = '';
      askDelete(deleting.has(item.id));
      paintEditor();
      editor.showModal();
      /* The dialog would focus its first control. On a phone that must not open the keyboard. */
      editor.focus();
    }
    function closeEditor() { if (editor.open) editor.close(); }
    editor.addEventListener('close', () => {
      /* The event comes late. By then another photo may be open. */
      if (editor.open) return;
      const { id } = editing;
      editing = null;
      if (drafts[id] && !drafts[id].saving) delete drafts[id];
      focusFrame(id);
    });
    byId('${ID.editorClose}').addEventListener('click', closeEditor);
    editor.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!saveBtn.disabled) saveEdit(editing);
    });
    /* A failure stays on screen. Once the editor has moved on, it names its photo, and an open editor covers the page notice. */
    function report(item, text) {
      if (editing && editing.id === item.id) { editorError.textContent = text; return; }
      const named = (item.name || captionOf(item) || 'Photo') + ': ' + text;
      showNotice(named, true);
      if (editing) editorError.textContent = named;
    }
    /* A list requested before a change may arrive after it, with the old data. */
    function reloadIfLoading() { if (loading) loadManagePage(currentCursor); }

    function saveEdit(item) {
      const draft = drafts[item.id];
      draft.saving = true;
      editorError.textContent = '';
      paintEditor();
      const body = { id: item.id };
      FIELDS.forEach(({ name }) => { body[name] = cleanField(draft[name]); });
      body.alt = altFromMeta(body, item.name || 'Film photograph');
      function failed(status) {
        draft.saving = false;
        if (editing && editing.id === item.id) paintEditor();
        report(item, status === 404 ? SAVE_GONE : SAVE_FAILED);
      }
      postJson('${ADMIN_API_PATHS.update}', body).then(({ ok, status, data }) => {
        if (!ok || !data.image) return failed(status);
        delete drafts[item.id];
        manageItems = manageItems.map((x) => (x.id === item.id ? data.image : x));
        renderManage();
        if (editing && editing.id === item.id) closeEditor();
        showNotice('Saved');
        reloadIfLoading();
      }).catch(() => failed(0));
    }

    deleteBtn.addEventListener('click', () => { askDelete(true); byId('${ID.editorKeep}').focus(); });
    byId('${ID.editorKeep}').addEventListener('click', () => { askDelete(false); deleteBtn.focus(); });
    confirmBtn.addEventListener('click', () => {
      const item = editing;
      const { id } = item;
      if (deleting.has(id)) return;
      deleting.add(id);
      editorError.textContent = '';
      paintEditor();
      function failed() {
        deleting.delete(id);
        if (editing && editing.id === id) { askDelete(false); paintEditor(); }
        report(item, DELETE_FAILED);
      }
      postJson('${ADMIN_API_PATHS.delete}', { id }).then(({ ok, status }) => {
        /* 404 means it is already gone, for example when a retry follows a lost response. */
        if (!ok && status !== 404) return failed();
        deleting.delete(id);
        const index = manageItems.findIndex((x) => x.id === id);
        const neighbour = manageItems[index + 1] || manageItems[index - 1];
        manageItems = manageItems.filter((x) => x.id !== id);
        renderManage();
        if (editing && editing.id === id) {
          closeEditor();
          if (neighbour) focusFrame(neighbour.id);
        }
        showNotice('Deleted');
        reloadIfLoading();
        loadStats();
      }).catch(failed);
    });

    byId('${ID.editorCopy}').addEventListener('click', () => {
      const link = window.location.origin + originalUrl(editing.id);
      navigator.clipboard.writeText(link).then(() => {
        const copy = byId('${ID.editorCopy}');
        copy.classList.add('copied');
        setTimeout(() => copy.classList.remove('copied'), 1500);
        editorError.textContent = 'Link copied';
        setTimeout(() => { if (editorError.textContent === 'Link copied') editorError.textContent = ''; }, 1500);
      }).catch(() => prompt('Copy link:', link));
    });

    /* ---- Loading ---- */

    function loadStats() {
      fetchWithRetry(ADMIN + '${ADMIN_API_PATHS.stats}', undefined, READ_RETRY).then((r) => {
        if (!r.ok) throw new Error('stats failed');
        return r.json();
      }).then((s) => {
        if (!s || typeof s.total !== 'number') throw new Error('stats malformed');
        stats.textContent = s.total
          ? photoCount(s.total) + ', ' + fmtSize(s.totalBytes) + (s.latestCreatedAt ? '. Last added ' + fmtDate(s.latestCreatedAt) : '')
          : '';
      }).catch(() => { stats.textContent = 'Couldn’t load the archive size.'; });
    }

    function loadManagePage(cursorParam) {
      const seq = ++loadSeq;
      loading = true;
      currentCursor = cursorParam || null;
      prevPageBtn.disabled = nextPageBtn.disabled = true;
      manageBody.setAttribute('aria-busy', 'true');
      const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (cursorParam) query.set('cursor', cursorParam);
      if (searchInput.value) query.set('q', searchInput.value);
      filters.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.match === searchInput.value)));
      return fetchWithRetry('${PUBLIC_PATHS.images}?' + query, { cache: 'no-store' }, READ_RETRY).then((resp) => {
        if (!resp.ok) throw new Error('load failed');
        return resp.json();
      }).then((data) => {
        if (seq !== loadSeq) return;
        loading = false;
        manageItems = data.items || [];
        nextCursor = data.cursor || null;
        prevPageBtn.disabled = !prevStack.length;
        nextPageBtn.disabled = !nextCursor;
        manageError.hidden = true;
        manageBody.removeAttribute('aria-busy');
        renderManage();
      }).catch(() => {
        if (seq !== loadSeq) return;
        loading = false;
        manageBody.removeAttribute('aria-busy');
        manageBody.replaceChildren();
        manageEmpty.hidden = true;
        manageError.hidden = false;
        manageError.querySelector('p').textContent = 'Couldn’t load photos. Check your connection.';
        byId('${ID.retryLoad}').onclick = () => loadManagePage(cursorParam);
      });
    }
    function searchNow() { searchTimer = null; prevStack = []; loadManagePage(null); }
    function turnPage(cursorParam) {
      loadManagePage(cursorParam).then(() => byId('${ID.searchInput}').scrollIntoView({ block: 'start' }));
    }

    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(searchNow, 200);
    });
    filters.forEach((button) => button.addEventListener('click', () => {
      clearTimeout(searchTimer);
      searchInput.value = searchInput.value === button.dataset.match ? '' : button.dataset.match;
      searchNow();
    }));
    prevPageBtn.addEventListener('click', () => { if (prevStack.length) turnPage(prevStack.pop()); });
    nextPageBtn.addEventListener('click', () => {
      if (!nextCursor) return;
      prevStack.push(currentCursor);
      turnPage(nextCursor);
    });

    /* ---- Placeholder colors ---- */

    function loadAllManage() {
      let all = [], failure = null;
      return forEachImagePage('${PUBLIC_PATHS.images}?limit=${LIST_LIMITS.maxPageSize}', (items) => { all = all.concat(items); }, (err) => { failure = err; }, { cache: 'no-store' })
        .then(() => { if (failure) throw failure; return all; });
    }
    function finishBackfill(text) {
      backfillRunning = false;
      backfillBtn.disabled = false;
      backfillBtn.textContent = '${LABEL.backfill}';
      showNotice(text);
    }
    function decodeColor(blob) {
      return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob), img = new Image();
        img.onload = () => { const color = placeholderFromImage(img); URL.revokeObjectURL(url); resolve(color); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
        img.src = url;
      });
    }
    function backfillOne(item) {
      return fetchWithRetry(imageUrl(item.id, ADMIN_BACKFILL_VARIANT), undefined, MUTATION_RETRY)
        .then((r) => { if (!r.ok) throw new Error('thumbnail failed'); return r.blob(); })
        .then(decodeColor)
        .then((color) => postJson('${ADMIN_API_PATHS.update}', { id: item.id, placeholder: color }))
        .then(({ ok }) => ok, () => false);
    }

    backfillBtn.addEventListener('click', () => {
      if (backfillRunning) {
        backfillCancelled = true;
        backfillBtn.disabled = true;
        backfillBtn.textContent = 'Stopping…';
        return;
      }
      backfillRunning = true;
      backfillCancelled = false;
      backfillBtn.disabled = true;
      backfillBtn.textContent = 'Working…';
      loadAllManage().then((all) => {
        const todo = all.filter((item) => !item.placeholder);
        if (!todo.length) return finishBackfill('Every photo has its color.');
        let nextIndex = 0, updated = 0, processed = 0;
        backfillBtn.textContent = 'Stop';
        backfillBtn.disabled = false;
        function worker() {
          if (backfillCancelled || nextIndex >= todo.length) return Promise.resolve();
          return backfillOne(todo[nextIndex++]).then((ok) => {
            if (ok) updated++;
            processed++;
            showNotice('Colors: ' + processed + ' / ' + todo.length, true);
            return worker();
          });
        }
        return Promise.all(Array.from({ length: BACKFILL_WORKERS }, worker)).then(() => {
          finishBackfill(backfillCancelled || updated < todo.length
            ? (backfillCancelled ? 'Stopped. ' : '') + 'Added colors to ' + updated + ' of ' + todo.length + ' photos.'
            : 'Added colors to ' + photoCount(updated) + '.');
        });
      }, () => finishBackfill('Couldn’t load the photo list, so no colors were added. Check your connection and try again.'));
    });

    loadManagePage(null);
    loadStats();
    return {
      /* A search about to start loads the new photos itself. */
      refresh() { if (!searchTimer) loadManagePage(currentCursor); loadStats(); },
    };
  }`;
}

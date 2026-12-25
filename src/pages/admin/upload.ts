import { ADMIN_API_PATHS } from '../../domain/contract';
import { PLACEHOLDER_DEFAULT } from '../../domain/placeholderColor';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_LABEL,
  UPLOAD_FORMAT_LABEL,
} from '../../domain/uploadPolicy';
import { ICON, ID, LABEL } from './markup';

/** Defines `initUpload(onUploaded)`. Needs ADMIN, FIELDS, detailsForm and the shared helpers from the composer. */
export function buildAdminUploadScript(): string {
  return `  function initUpload(onUploaded) {
    const queueList = byId('${ID.queueList}');
    const addPhotos = byId('${ID.addPhotos}');
    const filePicker = byId('${ID.filePicker}');
    const clearQueueBtn = byId('${ID.clearQueue}');
    const startUploadBtn = byId('${ID.startUpload}');
    const queuePanel = byId('${ID.queuePanel}');
    const queueTarget = byId('${ID.queueTarget}');
    const selectAllBtn = byId('${ID.selectAll}');
    const uploadStatus = byId('${ID.uploadStatus}');
    const uploadProgress = byId('${ID.uploadProgress}');
    const uploadCount = byId('${ID.uploadCount}');
    const uploadFill = byId('${ID.uploadFill}');

    const ALLOWED_UPLOAD_TYPES = ${JSON.stringify(ALLOWED_UPLOAD_MIME_TYPES)};
    const UPLOAD_FORMAT_LABEL = ${JSON.stringify(UPLOAD_FORMAT_LABEL)};
    const MAX_UPLOAD_LABEL = ${JSON.stringify(MAX_UPLOAD_LABEL)};
    const RETRY_HINT = ' Press ${LABEL.upload} to try again.';
    const UPLOAD_ATTEMPTS = 3;
    const UPLOAD_STALL_MS = 30000;
    const UPLOAD_RESPONSE_MS = 60000;
    /* Queue previews are this tall. Scans run to 25 megapixels, and a page full of those would exhaust a phone. */
    const PREVIEW_HEIGHT = 420;

    let queue = [];
    /* Photos the details below apply to. None means all. */
    const picked = new Set();
    let uploading = false;
    let reading = Promise.resolve();
    let uploadDone = 0;
    let uploadErrors = 0;
    let uploadFraction = 0;

    const isError = (item) => item.status === 'Error';
    const isPending = (item) => item.status === 'Queued' || item.status === 'Uploading';
    /* Pressing Upload settles the details of the photos in the queue. A change halfway could store half a word. */
    const isLocked = (item) => item.inRun;
    const withoutRun = (items) => items.filter((item) => !isLocked(item));
    const targets = () => (picked.size ? queue.filter((item) => picked.has(item)) : queue);
    function revokePreview(item) { if (item.preview) URL.revokeObjectURL(item.preview); }
    function setStatus(text, kind) {
      uploadStatus.className = kind || '';
      uploadStatus.textContent = text;
    }
    function newUploadId() {
      if (crypto.randomUUID) return crypto.randomUUID();
      const b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 15) | 64;
      b[8] = (b[8] & 63) | 128;
      let hex = '';
      for (let i = 0; i < 16; i++) {
        hex += (b[i] + 256).toString(16).slice(1);
        if (i === 3 || i === 5 || i === 7 || i === 9) hex += '-';
      }
      return hex;
    }

    const details = detailsForm(byId('${ID.queueFields}'), (name, value) => {
      withoutRun(targets()).forEach((item) => {
        item[name] = value;
        updateTile(item);
      });
    });

    /* The text every photo in the list agrees on, or null where they differ. */
    function commonValues(items) {
      const values = {};
      FIELDS.forEach(({ name }) => {
        const first = items.length ? items[0][name] : '';
        values[name] = items.every((item) => item[name] === first) ? first : null;
      });
      return values;
    }

    function buildTile(item) {
      const tile = el('div', 'queue-item');
      tile.dataset.name = item.file.name;
      const film = el('div', 'tile-film');
      const pick = el('button', 'pick');
      pick.type = 'button';
      pick.title = item.file.name;
      const img = el('img');
      img.alt = item.file.name;
      pick.append(img, el('span', 'status-badge'));
      pick.addEventListener('click', () => {
        if (!picked.delete(item)) picked.add(item);
        renderQueue();
      });
      const removeBtn = el('button', 'remove');
      removeBtn.type = 'button';
      removeBtn.innerHTML = ${JSON.stringify(ICON.close)};
      removeBtn.setAttribute('aria-label', 'Remove ' + item.file.name);
      removeBtn.addEventListener('click', () => {
        const next = tile.nextElementSibling;
        queue = queue.filter((q) => q !== item);
        picked.delete(item);
        revokePreview(item);
        if (uploading) updateProgress();
        renderQueue();
        (next.querySelector('.remove') || addPhotos).focus();
      });
      film.append(pick, removeBtn);
      tile.append(film, el('p', 'tile-caption'), el('p', 'error-text'));
      return tile;
    }

    function updateTile(item) {
      const { tile } = item;
      const stock = stockOf(item.filmStock);
      tile.dataset.status = item.status;
      tile.style.setProperty('--ar', item.width && item.height ? (item.width / item.height).toFixed(4) : '1.5');
      const img = tile.querySelector('.pick img');
      if (item.preview && img.getAttribute('src') !== item.preview) img.src = item.preview;
      tile.querySelector('.pick').setAttribute('aria-pressed', String(picked.has(item)));
      const badge = tile.querySelector('.status-badge');
      badge.hidden = item.status === 'Queued';
      badge.textContent = badge.hidden ? '' : item.status;
      tile.querySelector('.remove').hidden = item.status === 'Uploading';
      const caption = tile.querySelector('.tile-caption');
      caption.replaceChildren(...(stock ? [canPhoto(stock.photo)] : []), el('span', '', captionOf(item)));
      tile.querySelector('.error-text').textContent = isError(item) ? item.message : '';
    }

    function photoCount(n) { return n + ' photo' + (n === 1 ? '' : 's'); }

    /* Patches existing tiles instead of rebuilding them, so focus survives status changes. */
    function renderQueue() {
      queueList.querySelectorAll('.queue-item').forEach((tile) => {
        if (!queue.some((item) => item.tile === tile)) tile.remove();
      });
      queue.forEach((item) => {
        if (!item.tile) queueList.insertBefore(item.tile = buildTile(item), addPhotos);
        updateTile(item);
      });
      byId('${ID.film}').classList.toggle('loaded', queue.length > 0);
      queueList.classList.toggle('picking', picked.size > 0);
      queuePanel.hidden = !queue.length;
      startUploadBtn.disabled = uploading || !queue.length;
      startUploadBtn.textContent = uploading ? 'Uploading…' : '${LABEL.upload}' + (picked.size ? ' all ' + queue.length : '');
      selectAllBtn.hidden = !picked.size;
      const shown = targets();
      const open = withoutRun(shown);
      queueTarget.textContent = picked.size
        ? photoCount(picked.size) + ' picked'
        : uploading && open.length ? photoCount(open.length) + ' for the next upload'
        : queue.length > 1 ? 'All ' + queue.length + ' photos' : '1 photo';
      details.show(commonValues(open.length ? open : shown), !open.length);
    }

    function shrink(img, url) {
      const scale = PREVIEW_HEIGHT / img.naturalHeight;
      const canvas = document.createElement('canvas');
      const context = canvas.getContext && canvas.getContext('2d');
      if (!context || !canvas.toBlob || !(scale < 1)) return Promise.resolve(url);
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = PREVIEW_HEIGHT;
      return new Promise((resolve) => {
        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (!blob) return resolve(url);
          URL.revokeObjectURL(url);
          resolve(URL.createObjectURL(blob));
        }, 'image/jpeg', 0.8);
      });
    }

    function readPhoto(file) {
      return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          const photo = {
            width: img.naturalWidth || '',
            height: img.naturalHeight || '',
            placeholder: placeholderFromImage(img),
          };
          shrink(img, url).then((preview) => resolve(Object.assign(photo, { preview })));
        };
        img.onerror = () => resolve({ width: '', height: '', preview: url, placeholder: '${PLACEHOLDER_DEFAULT}' });
        img.src = url;
      });
    }

    function addFiles(files) {
      const valid = [], rejected = [];
      Array.from(files).forEach((file) => {
        (ALLOWED_UPLOAD_TYPES.includes(file.type) ? valid : rejected).push(file);
      });
      if (rejected.length) {
        setStatus('Skipped ' + rejected.map((file) => file.name).join(', ') + '. Only ' + UPLOAD_FORMAT_LABEL + ' files can be uploaded.', 'error');
      } else if (!uploading) {
        setStatus('');
        uploadProgress.hidden = true;
      }
      /* Photos added later get what the waiting ones already share. */
      const shared = commonValues(withoutRun(queue));
      const added = valid.map((file) => {
        const item = { file, uploadId: newUploadId(), status: 'Queued', message: '', inRun: false };
        FIELDS.forEach(({ name }) => { item[name] = shared[name] || ''; });
        return item;
      });
      queue.push(...added);
      renderQueue();
      /* One at a time, so only one full scan is decoded at once. */
      added.forEach((item) => {
        reading = reading.then(() => queue.includes(item) && readPhoto(item.file).then((photo) => {
          if (!queue.includes(item)) return revokePreview(photo);
          Object.assign(item, photo);
          updateTile(item);
        }));
        item.ready = reading;
      });
    }

    function uploadErrorMessage(status, data) {
      if (status === 409) return data.error || 'The archive is full.';
      if (status === 413) return 'This photo is over ' + MAX_UPLOAD_LABEL + '. Resize it, then add it again.';
      if (status === 400) return data.error || 'This file isn’t a supported photo. Use ' + UPLOAD_FORMAT_LABEL + '.';
      return 'The upload didn’t finish.' + RETRY_HINT;
    }

    function updateProgress() {
      const total = uploadDone + queue.filter((item) => item.inRun && isPending(item)).length;
      const current = queue.find((q) => q.status === 'Uploading');
      uploadProgress.hidden = false;
      uploadFill.style.transform = 'scaleX(' + (total > 0 ? (uploadDone + uploadFraction) / total : 0) + ')';
      uploadCount.textContent = uploadDone + ' / ' + total;
      const text = current ? current.file.name : '';
      if (uploadStatus.textContent !== text) setStatus(text);
      if (current && current.tile) current.tile.style.setProperty('--sent', uploadFraction);
    }
    function setUploadFraction(fraction) { uploadFraction = fraction; updateProgress(); }

    function buildUploadForm(item) {
      const fd = new FormData();
      fd.append('file', item.file);
      fd.append('name', item.file.name);
      fd.append('uploadId', item.uploadId);
      fd.append('alt', altFromMeta(item, item.file.name));
      if (item.width) fd.append('width', String(item.width));
      if (item.height) fd.append('height', String(item.height));
      if (item.placeholder) fd.append('placeholder', item.placeholder);
      FIELDS.forEach(({ name }) => {
        const v = cleanField(item[name]);
        if (v) fd.append(name, v);
      });
      return fd;
    }

    /* XHR rather than fetch: only XHR reports upload progress, which the stall timer needs. */
    function sendUploadOnce(item) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let timer = null;
        function watch(ms) {
          clearTimeout(timer);
          timer = setTimeout(() => { xhr.abort(); reject(new Error('Upload stalled')); }, ms);
        }
        xhr.open('POST', ADMIN + '${ADMIN_API_PATHS.upload}');
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && e.total) setUploadFraction(e.loaded / e.total);
          watch(UPLOAD_STALL_MS);
        };
        xhr.upload.onload = () => { setUploadFraction(1); watch(UPLOAD_RESPONSE_MS); };
        xhr.onload = () => {
          clearTimeout(timer);
          let data = null;
          try { data = JSON.parse(xhr.responseText); } catch (e) {}
          resolve({ status: xhr.status, data: data || {} });
        };
        xhr.onerror = () => { clearTimeout(timer); reject(new Error('Network error')); };
        setUploadFraction(0);
        watch(UPLOAD_STALL_MS);
        xhr.send(buildUploadForm(item));
      });
    }

    /* Safe to retry because the server returns the existing photo for a repeated uploadId. */
    function sendUpload(item) {
      return retryWithBackoff(() => sendUploadOnce(item), (res) => res.status >= 500, UPLOAD_ATTEMPTS, 1000, 8000);
    }

    function failUpload(item, message) {
      item.status = 'Error';
      item.inRun = false;
      item.message = message;
      uploadErrors++;
    }

    function finishRun() {
      uploading = false;
      const uploaded = uploadDone - uploadErrors;
      setStatus(uploadErrors
        ? uploadErrors + ' failed, ' + uploaded + ' uploaded. The failed photos are still here.' + RETRY_HINT
        : photoCount(uploadDone) + ' uploaded', uploadErrors ? 'error' : '');
      uploadProgress.hidden = !uploadErrors;
      uploadFill.style.transform = 'scaleX(1)';
      uploadCount.textContent = uploadDone + ' / ' + uploadDone;
      queue = queue.filter((q) => {
        if (q.status !== 'Done') return true;
        picked.delete(q);
        revokePreview(q);
        return false;
      });
      renderQueue();
      if (uploaded) onUploaded();
    }

    function uploadNext() {
      const item = queue.find((q) => q.inRun && q.status === 'Queued');
      if (!item) { finishRun(); return; }
      item.status = 'Uploading';
      renderQueue();
      /* The size and colour go with the photo, so it has to be read first. */
      item.ready.then(() => sendUpload(item)).then((res) => {
        if (res.status >= 200 && res.status < 300 && res.data.ok) item.status = 'Done';
        else failUpload(item, uploadErrorMessage(res.status, res.data));
      }, () => {
        failUpload(item, 'The connection dropped during upload.' + RETRY_HINT);
      }).then(() => {
        uploadDone++;
        uploadFraction = 0;
        renderQueue();
        uploadNext();
      });
    }

    /* The whole page takes a drop. A photo dropped beside a small target would open in place of the page. */
    let dragLeft = 0;
    /* Text dragged into a field is the browser's business. */
    const hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    document.addEventListener('dragover', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      clearTimeout(dragLeft);
      document.body.classList.add('dragging');
      dragLeft = setTimeout(() => document.body.classList.remove('dragging'), 150);
    });
    document.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      addFiles(e.dataTransfer.files);
    });
    addPhotos.addEventListener('click', () => filePicker.click());
    filePicker.addEventListener('change', () => {
      if (filePicker.files && filePicker.files.length) addFiles(filePicker.files);
      /* Lets the same photo be picked again after it was removed. */
      filePicker.value = '';
    });
    selectAllBtn.addEventListener('click', () => {
      picked.clear();
      renderQueue();
      queueTarget.focus({ preventScroll: true });
    });
    clearQueueBtn.addEventListener('click', () => {
      queue = queue.filter((q) => {
        if (q.status === 'Uploading') return true;
        revokePreview(q);
        return false;
      });
      picked.clear();
      if (uploading) updateProgress();
      else { setStatus(''); uploadProgress.hidden = true; }
      renderQueue();
      addPhotos.focus();
    });
    startUploadBtn.addEventListener('click', () => {
      if (uploading) return;
      queue.forEach((q) => { if (isError(q)) { q.status = 'Queued'; q.message = ''; } });
      if (!queue.some((q) => q.status === 'Queued')) return;
      queue.forEach((q) => { q.inRun = true; });
      uploading = true;
      uploadDone = 0;
      uploadErrors = 0;
      uploadNext();
    });
    window.addEventListener('beforeunload', (e) => { if (uploading) e.preventDefault(); });

    renderQueue();
  }`;
}

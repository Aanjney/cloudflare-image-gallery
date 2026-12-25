import { UPLOAD_ACCEPT_ATTRIBUTE } from '../../domain/uploadPolicy';
import { ICON as GALLERY_ICON } from '../gallery/markup';
import { photoUrl } from '../gallery/photos';
import { HOUSE_TONE, STOCKS } from '../gallery/stocks';

export const ID = {
  film: 'film',
  filePicker: 'filePicker',
  queueList: 'queueList',
  addPhotos: 'addPhotos',
  uploadProgress: 'uploadProgress',
  uploadCount: 'uploadCount',
  uploadFill: 'uploadFill',
  uploadStatus: 'uploadStatus',
  queuePanel: 'queuePanel',
  queueTarget: 'queueTarget',
  selectAll: 'selectAll',
  queueFields: 'queueFields',
  clearQueue: 'clearQueue',
  startUpload: 'startUpload',
  searchInput: 'searchInput',
  rollFilter: 'rollFilter',
  manageError: 'manageError',
  retryLoad: 'retryLoad',
  manageBody: 'manageBody',
  manageEmpty: 'manageEmpty',
  pager: 'pager',
  pageInfo: 'pageInfo',
  prevPage: 'prevPage',
  nextPage: 'nextPage',
  stats: 'stats',
  backfillPlaceholders: 'backfillPlaceholders',
  notice: 'notice',
  editor: 'editor',
  editorPhoto: 'editorPhoto',
  editorFile: 'editorFile',
  editorFields: 'editorFields',
  editorError: 'editorError',
  editorActions: 'editorActions',
  editorSave: 'editorSave',
  editorCopy: 'editorCopy',
  editorDelete: 'editorDelete',
  editorConfirm: 'editorConfirm',
  editorConfirmDelete: 'editorConfirmDelete',
  editorKeep: 'editorKeep',
  editorClose: 'editorClose',
} as const;

export const LABEL = {
  upload: 'Upload',
  backfill: 'Add missing colors',
} as const;

const line = (d: string) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export const ICON = {
  ...GALLERY_ICON,
  add: line('M12 4v16M4 12h16'),
  // The gallery page itself: one big photo over two small ones.
  gallery: line('M3 4h18v9H3zM3 16.5h8V21H3zM14 16.5h7V21h-7z'),
  remove: line('M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6'),
  search: line('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21'),
};

const rollFilters = STOCKS.map(
  ({ name, tone, match, photo }) =>
    `<button type="button" data-tone="${tone}" data-match="${match}" aria-pressed="false" aria-label="Only ${name}" title="${name}"><img class="can" src="${photo?.src}" width="${photo?.width}" height="300" alt="" /></button>`,
).join('');

export function buildAdminBody(): string {
  return `<header class="bench" data-tone="${HOUSE_TONE}">
  <div class="bench-head">
    <h1>Load film</h1>
    <nav class="tools" aria-label="Site">
      <a href="/" aria-label="View gallery" title="View gallery">${ICON.gallery}</a>
      <button type="button" id="themeToggle" aria-label="Toggle light/dark mode">${ICON.bulb}</button>
    </nav>
  </div>
  <div class="film" id="${ID.film}">
    <img class="cartridge" src="${photoUrl('kodak-gold-large-v1.webp')}" width="466" height="800" alt="" />
    <div class="film-frames" id="${ID.queueList}">
      <button type="button" class="add" id="${ID.addPhotos}">${ICON.add}<span>Add photos</span></button>
    </div>
  </div>
  <input id="${ID.filePicker}" type="file" accept="${UPLOAD_ACCEPT_ATTRIBUTE}" multiple hidden />
  <div class="upload-state">
    <div id="${ID.uploadProgress}" class="progress" hidden>
      <div class="progress-track"><div class="progress-fill" id="${ID.uploadFill}"></div></div>
      <span id="${ID.uploadCount}"></span>
    </div>
    <p id="${ID.uploadStatus}" role="status"></p>
  </div>
  <section class="queue-panel" id="${ID.queuePanel}" aria-labelledby="${ID.queueTarget}" hidden>
    <div class="queue-target">
      <h2 id="${ID.queueTarget}" tabindex="-1" aria-live="polite"></h2>
      <button type="button" class="quiet" id="${ID.selectAll}" hidden>Back to all</button>
    </div>
    <div class="details" id="${ID.queueFields}"></div>
    <div class="actions">
      <button type="button" class="primary" id="${ID.startUpload}">${LABEL.upload}</button>
      <button type="button" class="quiet" id="${ID.clearQueue}">Clear all</button>
    </div>
  </section>
</header>

<main>
  <div class="finder">
    <label class="search">${ICON.search}<input id="${ID.searchInput}" type="search" aria-label="Search photos" placeholder="Search" autocomplete="off" enterkeyhint="search" /></label>
    <div class="cans" id="${ID.rollFilter}" role="group" aria-label="Film">${rollFilters}</div>
  </div>
  <div class="message" id="${ID.manageError}" role="alert" hidden><p></p><button type="button" class="primary" id="${ID.retryLoad}">Try again</button></div>
  <p class="message" id="${ID.manageEmpty}" hidden></p>
  <div id="${ID.manageBody}"></div>
</main>

<footer class="foot">
  <nav class="pager" id="${ID.pager}" aria-label="Pages" hidden>
    <button type="button" id="${ID.prevPage}" aria-label="Newer photos">${ICON.prev}</button>
    <span id="${ID.pageInfo}"></span>
    <button type="button" id="${ID.nextPage}" aria-label="Older photos">${ICON.next}</button>
  </nav>
  <p id="${ID.stats}" role="status"></p>
  <button type="button" class="quiet" id="${ID.backfillPlaceholders}" title="Gives photos without a placeholder color one, shown while the photo loads">${LABEL.backfill}</button>
</footer>

<p class="notice" id="${ID.notice}" role="status"></p>

<dialog class="editor" id="${ID.editor}" aria-label="Edit photo" data-tone="${HOUSE_TONE}">
  <div class="editor-photo"><img id="${ID.editorPhoto}" alt="" /></div>
  <form class="editor-side" method="dialog" novalidate>
    <p class="editor-file" id="${ID.editorFile}"></p>
    <div class="details" id="${ID.editorFields}"></div>
    <p class="error-text" id="${ID.editorError}" role="alert"></p>
    <div class="actions" id="${ID.editorActions}">
      <button type="submit" class="primary" id="${ID.editorSave}">Save</button>
      <button type="button" class="square" id="${ID.editorCopy}" aria-label="Copy link" title="Copy link">${ICON.copy}</button>
      <button type="button" class="square" id="${ID.editorDelete}" aria-label="Delete photo" title="Delete photo">${ICON.remove}</button>
    </div>
    <div class="confirm" id="${ID.editorConfirm}" role="group" aria-label="Delete photo" hidden>
      <p>Delete this photo from the gallery and storage? It can’t be undone.</p>
      <div class="actions">
        <button type="button" class="primary" id="${ID.editorConfirmDelete}">Delete</button>
        <button type="button" class="quiet" id="${ID.editorKeep}">Keep it</button>
      </div>
    </div>
  </form>
  <button type="button" class="editor-close" id="${ID.editorClose}" aria-label="Close">${ICON.close}</button>
</dialog>`;
}

import { DESCRIPTIVE_FIELDS, META_FIELDS } from '../../domain/imageMeta';
import { buildBrowserPlaceholderColorHelper } from '../../domain/placeholderColor';
import { buildBrowserImageUrlHelper } from '../../domain/imageVariants';
import { THEME_COLORS } from '../gallery/stocks';
import {
  emitBrowserByIdHelper,
  emitBrowserFetchHelper,
  emitBrowserPageWalker,
  emitBrowserTitleCase,
  wrapClientIife,
} from '../shared/script';
import { emitThemeToggle } from '../shared/theme';
import { buildAdminDetailsScript } from './details';
import { buildAdminManageScript } from './manage';
import { buildAdminUploadScript } from './upload';

/** The film comes first: a roll is one film, so it is the first thing to set. */
const FIELDS = [...DESCRIPTIVE_FIELDS]
  .sort((a, b) => Number(b === 'filmStock') - Number(a === 'filmStock'))
  .map((name) => ({
    name,
    label: META_FIELDS[name].label,
    placeholder: `e.g. ${META_FIELDS[name].example}`,
    maxLength: META_FIELDS[name].maxLength,
  }));

export function buildAdminScript(adminPrefix: string): string {
  return wrapClientIife(`  const ADMIN = ${JSON.stringify(adminPrefix)};
  const FIELDS = ${JSON.stringify(FIELDS)};
${emitBrowserByIdHelper()}
${buildBrowserImageUrlHelper()}
${buildBrowserPlaceholderColorHelper()}
${emitBrowserTitleCase()}
  function altFromMeta(meta, fallback) {
    const parts = [meta.filmStock, meta.cameraBody, meta.location, meta.year].filter(Boolean);
    return parts.length ? 'Film photograph: ' + parts.join(', ') : fallback;
  }
  function cleanField(v) { return String(v || '').trim().toUpperCase(); }
  function captionOf(photo) {
    return [titleCase(String(photo.location || '').trim()), String(photo.year || '').trim()].filter(Boolean).join(', ');
  }
${emitBrowserFetchHelper()}
${emitBrowserPageWalker()}
${emitThemeToggle(THEME_COLORS)}
${buildAdminDetailsScript()}
${buildAdminUploadScript()}
${buildAdminManageScript()}

  /* Dialogs move focus in code, and browsers then draw the ring even after a tap. */
  const root = document.documentElement;
  document.addEventListener('pointerdown', () => root.classList.add('by-pointer'), true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab') root.classList.remove('by-pointer'); }, true);

  initThemeToggle();
  const archive = initManage();
  initUpload(archive.refresh);`);
}

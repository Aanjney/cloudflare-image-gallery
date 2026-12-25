import { GALLERY_GRID_VARIANTS, imagePath } from '../../domain/imageVariants';
import type { ListResponse } from '../../types';
import { emitThemeBootstrap } from '../shared/theme';
import { STRIP_SIZES, buildGalleryBody } from './markup';
import { buildGalleryScript } from './script';
import { THEME_COLORS } from './stocks';
import { buildGalleryStyles } from './styles';

/** Drops the comments and indentation of our own scripts and styles. Only whole-line comments, so strings are safe. */
const slim = (text: string) =>
  text.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\n/gm, '').replace(/^[ \t]+/gm, '');

const STYLES = slim(buildGalleryStyles());
const BODY = buildGalleryBody();

/** The strip shows three photos on a phone and four on most desktops. */
const STRIP_PRELOADS = 4;

const pickSome = <T>(list: T[], count: number): T[] => {
  const rest = [...list];
  return Array.from(
    { length: Math.min(count, rest.length) },
    () => rest.splice(Math.floor(Math.random() * rest.length), 1)[0],
  );
};

/** Lets the browser fetch the first photos before it has read the script that shows them. */
const stripPreload = (id: string, index: number) => {
  const srcset = GALLERY_GRID_VARIANTS.map((v) => `${imagePath(id, v)} ${v.width}w`).join(', ');
  const media = index === STRIP_PRELOADS - 1 ? ' media="(min-width: 641px)"' : '';
  return `<link rel="preload" as="image" imagesrcset="${srcset.replaceAll('&', '&amp;')}" imagesizes="${STRIP_SIZES}"${media} fetchpriority="high" />`;
};

/** Everything that does not need the photo list, so the Worker can send it at once. */
export function buildGalleryShell(baseUrl: string): string {
  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ImageGallery',
    name: 'Stills from my film camera',
    description: 'A curated collection of photographs I took with my film camera.',
    url: baseUrl,
  });

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>Stills from my film camera</title>
<meta name="description" content="A curated collection of photographs I took with my film camera." />
<meta name="theme-color" content="${THEME_COLORS.dark}" />
${emitThemeBootstrap(THEME_COLORS)}
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<meta property="og:type" content="website" />
<meta property="og:title" content="Stills from my film camera" />
<meta property="og:description" content="A curated collection of photographs I took with my film camera." />
<meta property="og:url" content="${baseUrl}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="canonical" href="${baseUrl}" />
<script type="application/ld+json">${structuredData}</script>
${STYLES}
</head>
<body>
${BODY}
`;
}

/** The rest of the page. Without a first page, the browser requests it from the API instead. */
export function buildGalleryTail(firstPage: ListResponse | null): string {
  const stripIds = pickSome(firstPage?.items ?? [], STRIP_PRELOADS).map(({ id }) => id);
  return `${stripIds.map(stripPreload).join('\n')}
${slim(buildGalleryScript(firstPage, stripIds))}
</body>
</html>`;
}

export const buildGalleryHTML = (baseUrl: string, firstPage: ListResponse | null = null) =>
  buildGalleryShell(baseUrl) + buildGalleryTail(firstPage);

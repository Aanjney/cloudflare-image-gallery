import type { ListResponse } from '../../types';
import { emitThemeBootstrap } from '../shared/theme';
import { FONT_PRELOADS } from './fonts';
import { buildGalleryBody } from './markup';
import { buildGalleryScript } from './script';
import { THEME_COLORS } from './stocks';
import { buildGalleryStyles } from './styles';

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
${FONT_PRELOADS}
<meta property="og:type" content="website" />
<meta property="og:title" content="Stills from my film camera" />
<meta property="og:description" content="A curated collection of photographs I took with my film camera." />
<meta property="og:url" content="${baseUrl}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="canonical" href="${baseUrl}" />
<script type="application/ld+json">${structuredData}</script>
${buildGalleryStyles()}
</head>
<body>
${buildGalleryBody()}
`;
}

/** The rest of the page. Without a first page, the browser requests it from the API instead. */
export function buildGalleryTail(firstPage: ListResponse | null): string {
  return `${buildGalleryScript(firstPage)}
</body>
</html>`;
}

export const buildGalleryHTML = (baseUrl: string, firstPage: ListResponse | null = null) =>
  buildGalleryShell(baseUrl) + buildGalleryTail(firstPage);

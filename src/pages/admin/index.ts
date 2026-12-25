import { FONT_PRELOADS } from '../gallery/fonts';
import { THEME_COLORS } from '../gallery/stocks';
import { emitThemeBootstrap } from '../shared/theme';
import { buildAdminBody } from './markup';
import { buildAdminScript } from './script';
import { buildAdminStyles } from './styles';

export function buildAdminHTML(adminPrefix: string): string {
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>Admin · Stills from my film camera</title>
<meta name="robots" content="noindex, nofollow" />
<meta name="theme-color" content="${THEME_COLORS.dark}" />
${emitThemeBootstrap(THEME_COLORS)}
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
${FONT_PRELOADS}
${buildAdminStyles()}
</head>
<body>
${buildAdminBody()}

${buildAdminScript(adminPrefix)}
</body>
</html>`;
}

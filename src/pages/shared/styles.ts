export const RESET_CSS = `*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}`;

/** A page that sets `display` on `.material-symbols-outlined` must do so before this block. */
export const ICON_CSS = `.material-symbols-outlined{
  font-variation-settings:'FILL' 0,'wght' 400,'GRAD' 0,'opsz' 24;
  vertical-align:middle;
}
.icon-dark,.icon-light{display:none}
[data-theme="dark"] .icon-light{display:inline}
[data-theme="light"] .icon-dark{display:inline}`;

/**
 * Names the Material Symbols ligatures a page uses. `icon.x` is the ligature text, and
 * `iconNames` is the font request's `icon_names` value, so the font ships exactly these glyphs.
 */
export function iconSet<const N extends string>(names: readonly N[]) {
  const icon = Object.fromEntries(names.map((name) => [name, name])) as { [K in N]: K };
  return { icon, iconNames: [...names].sort().join(',') };
}

/** Film perforations, as a background that repeats along x. */
export const HOLE_ROW = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='18'%3E%3Crect x='5' y='4' width='12' height='10' rx='2.5' fill='%23fff'/%3E%3C/svg%3E")`;

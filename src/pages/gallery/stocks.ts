type Ink = { paper: string; ink: string };

type Tone = { light: Ink; dark: Ink; can: string; label: string };

/** One colour world per film stock. `can` and `label` paint the film canister. */
const TONES = {
  colorplus: {
    light: { paper: '#c92115', ink: '#fff1cf' },
    dark: { paper: '#1c0503', ink: '#ff6f5b' },
    can: '#e8321f',
    label: '#ffd23f',
  },
  ultramax: {
    light: { paper: '#1b3fd8', ink: '#ffd84a' },
    dark: { paper: '#050b29', ink: '#8fa8ff' },
    can: '#2450ff',
    label: '#ffd84a',
  },
  gold: {
    light: { paper: '#ffc21a', ink: '#3a0d00' },
    dark: { paper: '#191000', ink: '#ffc21a' },
    can: '#ffb400',
    label: '#c92115',
  },
  vision: {
    light: { paper: '#0b5a41', ink: '#ffc4db' },
    dark: { paper: '#03150e', ink: '#ffb0d0' },
    can: '#0f8a62',
    label: '#ffc4db',
  },
  shadow: {
    light: { paper: '#0f0f11', ink: '#f2f2ee' },
    dark: { paper: '#000000', ink: '#f2f2ee' },
    can: '#e9e9e4',
    label: '#1a1a1c',
  },
  tangerine: {
    light: { paper: '#f26a1b', ink: '#1f0a00' },
    dark: { paper: '#1a0900', ink: '#ff8f4a' },
    can: '#ff7a26',
    label: '#1f0a00',
  },
  lilac: {
    light: { paper: '#c9b6ff', ink: '#23104f' },
    dark: { paper: '#0f0722', ink: '#c9b6ff' },
    can: '#a98bff',
    label: '#23104f',
  },
  sky: {
    light: { paper: '#8fd3f0', ink: '#06283a' },
    dark: { paper: '#031620', ink: '#8fd3f0' },
    can: '#52bfe8',
    label: '#06283a',
  },
} satisfies Record<string, Tone>;

export type ToneName = keyof typeof TONES;

/** The gallery shows chapters in this order. A stock matches when its name contains `match`. */
export const STOCKS: { match: string; tone: ToneName; name: string; maker: string; iso: string }[] =
  [
    { match: 'COLORPLUS', tone: 'colorplus', name: 'ColorPlus', maker: 'Kodak', iso: '200' },
    { match: 'ULTRAMAX', tone: 'ultramax', name: 'Ultramax', maker: 'Kodak', iso: '400' },
    { match: 'KODAK GOLD', tone: 'gold', name: 'Gold', maker: 'Kodak', iso: '200' },
    {
      match: 'PANCHROME VISION3 250D',
      tone: 'vision',
      name: 'Vision3',
      maker: 'Panchrome',
      iso: '250D',
    },
    // The index holds three spellings of this one.
    { match: 'SHADOW', tone: 'shadow', name: 'Agent Shadow', maker: 'Kosmo Foto', iso: '400' },
  ];

/** Stocks not listed above take these in turn. */
export const SPARE_TONES: ToneName[] = ['tangerine', 'lilac', 'sky'];

/** The hero, the footer and the browser chrome. */
export const HOUSE_TONE: ToneName = 'gold';

export const THEME_COLORS = {
  dark: TONES[HOUSE_TONE].dark.paper,
  light: TONES[HOUSE_TONE].light.paper,
};

const inkVars = ({ paper, ink }: Ink) => `--paper:${paper};--ink:${ink}`;

export const TONE_CSS = Object.entries(TONES)
  .map(
    ([name, tone]) =>
      `[data-tone=${name}]{${inkVars(tone.light)};--can:${tone.can};--label:${tone.label}}
[data-theme=dark] [data-tone=${name}]{${inkVars(tone.dark)}}`,
  )
  .join('\n');

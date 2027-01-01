export const palette = {
  violet: '#6C4CF1',
  violetDeep: '#4B2FD6',
  pink: '#FF4D8D',
  orange: '#FF8A3D',
  lime: '#C6F432',
  /** the dark navy of the logo's bus windows */
  navy: '#1D1640',
  mint: '#2ED3A1',
  sky: '#36B5FF',
  red: '#FF5A5F',
  amber: '#FFB020',
};

export interface Theme {
  dark: boolean;
  bg: string;
  bgAlt: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  textDim: string;
  textFaint: string;
  primary: string;
  primaryText: string;
  accent: string;
  success: string;
  danger: string;
  warning: string;
  heroGradient: [string, string, string];
  cardGradient: [string, string];
  shadow: string;
  /** soft primary wash for icon tiles, selected rows, time boxes */
  tint: string;
  /** brand highlight (logo lime) and the ink that sits on it — never use `highlight` as a text colour on light surfaces */
  highlight: string;
  onHighlight: string;
  /** fill + foreground for "selected" controls (chips, segmented thumb): navy/lime in light, lime/navy in dark */
  active: string;
  onActive: string;
  /** readable version of the lime accent for text/icons on this theme's surfaces */
  highlightText: string;
  /** status colours dark enough to be used as text on this theme's surfaces */
  successText: string;
  warningText: string;
}

export const lightTheme: Theme = {
  dark: false,
  // surfaces stay neutral; the colour lives in the map, the route line and the one accent
  bg: '#FAFAFA',
  bgAlt: '#F4F4F5',
  card: '#FFFFFF',
  cardAlt: '#F4F4F5',
  border: 'rgba(23,21,31,0.09)',
  text: '#17151F',
  textDim: '#55525F',
  textFaint: '#737080',
  primary: palette.violet,
  primaryText: '#FFFFFF',
  accent: palette.pink,
  success: '#13B886',
  danger: palette.red,
  warning: '#E89A00',
  // one flat colour — the logo's purple — on every header (kept as a 3-stop list for LinearGradient)
  heroGradient: ['#6C4CF1', '#6C4CF1', '#6C4CF1'],
  cardGradient: ['#FFFFFF', '#F7F4FF'],
  shadow: '#000000',
  tint: '#F1EEFE',
  highlight: palette.lime,
  onHighlight: palette.navy,
  active: palette.violet,
  onActive: '#FFFFFF',
  highlightText: palette.violet,
  successText: '#0B7A58',
  warningText: '#8A5A00',
};

export const darkTheme: Theme = {
  dark: true,
  bg: '#141415',
  bgAlt: '#0F0F10',
  card: '#19191B',
  cardAlt: '#232325',
  border: 'rgba(237,237,237,0.10)',
  text: '#EDEDED',
  textDim: '#A1A1A6',
  textFaint: '#85858B',
  primary: '#8B70FF',
  primaryText: '#FFFFFF',
  accent: palette.pink,
  success: palette.mint,
  danger: palette.red,
  warning: palette.amber,
  heroGradient: ['#4B2FD6', '#4B2FD6', '#4B2FD6'],
  cardGradient: ['#1B1633', '#16122B'],
  shadow: '#000000',
  tint: '#27233A',
  highlight: palette.lime,
  onHighlight: palette.navy,
  active: '#8B70FF',
  onActive: '#FFFFFF',
  highlightText: palette.lime,
  successText: palette.mint,
  warningText: palette.amber,
};

export const busTypeColor: Record<string, string> = {
  ordinary: palette.sky,
  express: palette.orange,
  superfast: palette.pink,
  ac: palette.mint,
  govt: palette.violet,
  mini: palette.amber,
  night: '#5B6CFF',
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };

/** 4-pt spacing scale. `screen` is the horizontal page gutter used by every screen. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, screen: 16 };

/** Bottom corner radius shared by every gradient header. */
export const HEADER_RADIUS = radius.xl;

/**
 * Type scale. Line heights are generous on purpose: Bengali glyphs carry matras above and
 * below the line and get clipped with the tight defaults.
 */
export const type = {
  display: { fontSize: 30, lineHeight: 42 },
  title: { fontSize: 22, lineHeight: 32 },
  heading: { fontSize: 17, lineHeight: 26 },
  body: { fontSize: 15, lineHeight: 23 },
  label: { fontSize: 14, lineHeight: 21 },
  caption: { fontSize: 13, lineHeight: 20 },
  mono: { fontSize: 15, lineHeight: 22 },
} as const;

/** Line height for an ad-hoc font size, matching the scale above. */
export const lineHeightFor = (fontSize: number) => Math.round(fontSize * 1.45);

/** One shadow recipe for the whole app. level 1 = list rows, 2 = cards, 3 = floating (search card, tab bar). */
export function elevation(theme: Theme, level: 1 | 2 | 3 = 2) {
  // small, soft and neutral: depth comes from the hairline, the shadow only lifts
  const spec = { 1: [0.04, 4, 1, 1], 2: [0.06, 8, 2, 2], 3: [0.1, 16, 6, 5] }[level];
  return {
    shadowColor: theme.shadow,
    shadowOpacity: theme.dark ? 0 : spec[0],
    shadowRadius: spec[1],
    shadowOffset: { width: 0, height: spec[2] },
    elevation: spec[3],
  };
}

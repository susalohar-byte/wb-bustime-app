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
}

export const lightTheme: Theme = {
  dark: false,
  bg: '#F7F5FF',
  bgAlt: '#EFEBFF',
  card: '#FFFFFF',
  cardAlt: '#F3F0FF',
  border: '#E6E1FA',
  text: '#1D1640',
  textDim: '#5D5878',
  textFaint: '#9A95B5',
  primary: palette.violet,
  primaryText: '#FFFFFF',
  accent: palette.pink,
  success: '#13B886',
  danger: palette.red,
  warning: '#E89A00',
  heroGradient: ['#6C4CF1', '#9B4DF3', '#FF4D8D'],
  cardGradient: ['#FFFFFF', '#F7F4FF'],
  shadow: '#4B2FD6',
};

export const darkTheme: Theme = {
  dark: true,
  bg: '#0E0A24',
  bgAlt: '#140F30',
  card: '#1A1438',
  cardAlt: '#251D4D',
  border: '#322A5E',
  text: '#F4F2FF',
  textDim: '#B7B1D6',
  textFaint: '#726C93',
  primary: '#8B70FF',
  primaryText: '#FFFFFF',
  accent: palette.pink,
  success: palette.mint,
  danger: palette.red,
  warning: palette.amber,
  heroGradient: ['#3B22B8', '#6C2FD1', '#C2307A'],
  cardGradient: ['#1B1633', '#16122B'],
  shadow: '#000000',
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

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

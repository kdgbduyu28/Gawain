import { createTheme } from '@kdgbduyu28/rn-kit/theme';

import type { Scheme } from '@kdgbduyu28/rn-kit/theme';

export type { Scheme };

const shared = {
  // Deep green: white text on it is 5.5:1.
  primary: '#047857',
  accent: '#F59E0B',
  danger: '#DC2626',
  /** Text and icons sitting on brand-colored backgrounds. */
  onColor: '#FFFFFF',
};

const light = {
  ...shared,
  primarySoft: '#E7F6EF',
  primaryText: '#047857',
  bg: '#F4F5F3',
  card: '#FFFFFF',
  /** Inputs, chips and other fills that sit on a card. */
  surface: '#F0F2EF',
  text: '#1C211E',
  muted: '#68706B',
  line: '#E4E7E3',
  warnSoft: '#FEF3C7',
  warnText: '#92400E',
  dangerSoft: '#FEE2E2',
  dangerText: '#B91C1C',
  overlay: 'rgba(0,0,0,0.45)',
};

export type Palette = typeof light;

const dark: Palette = {
  ...shared,
  primarySoft: '#0F2E24',
  primaryText: '#34D399',
  bg: '#0D0F0E',
  card: '#181B19',
  surface: '#232724',
  text: '#EEF1EE',
  muted: '#9AA39D',
  line: '#2A2F2C',
  warnSoft: '#33270C',
  warnText: '#FBBF24',
  dangerSoft: '#3A1414',
  dangerText: '#F87171',
  overlay: 'rgba(0,0,0,0.65)',
};

/**
 * The active palette (`C`), StyleSheets built once per scheme (`themed`, in place of
 * StyleSheet.create) and the scheme switch. Call `setScheme` before rendering; the root
 * layout keys the tree on the scheme so every screen re-renders with it.
 */
export const { C, themed, setScheme, getScheme } = createTheme<Palette>({ light, dark });

export const R = { sm: 6, md: 10, lg: 14, pill: 999 };

export const MAX_WIDTH = 720;

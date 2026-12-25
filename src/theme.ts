import { createTheme } from '@kdgbduyu28/rn-kit/theme';

import type { Scheme } from '@kdgbduyu28/rn-kit/theme';
import { Palette, dark, light } from './palette';

export type { Palette, Scheme };

/**
 * The active palette (`C`), StyleSheets built once per scheme (`themed`, in place of
 * StyleSheet.create) and the scheme switch. Call `setScheme` before rendering; the root
 * layout keys the tree on the scheme so every screen re-renders with it.
 */
export const { C, themed, setScheme, getScheme } = createTheme<Palette>({ light, dark });

export const R = { sm: 6, md: 10, lg: 14, pill: 999 };

export const MAX_WIDTH = 720;

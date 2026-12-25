import { describe, expect, it } from 'vitest';
import { dark, light } from './palette';

const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// WCAG AA for normal text.
const AA = 4.5;

describe.each([
  ['light', light],
  ['dark', dark],
] as const)('%s palette', (_name, p) => {
  it.each(['text', 'muted', 'primaryText', 'warnText', 'dangerText'] as const)('%s is readable on every page and card fill', (key) => {
    for (const bg of ['bg', 'card', 'surface', 'primarySoft'] as const) {
      expect(contrast(p[key], p[bg]), `${key} on ${bg}`).toBeGreaterThanOrEqual(AA);
    }
  });

  it('warnings are readable on their own fill', () => {
    expect(contrast(p.warnText, p.warnSoft)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.dangerText, p.dangerSoft)).toBeGreaterThanOrEqual(AA);
  });

  it('text is readable on brand fills', () => {
    expect(contrast(p.onColor, p.primary)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.onColor, p.danger)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(AA);
  });
});

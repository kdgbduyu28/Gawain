/// <reference types="node" />
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ALLERGIES, BUDGET_LEVEL, CUISINES, DISLIKES, EQUIPMENT, GOALS, MEAL_LABEL, MEALS, RESTRICTIONS, SHOPS, VIBES } from '../lib/meals/labels';
import { holidays } from '../lib/meals/phcalendar';
import { SECTION_LABEL } from '../lib/meals/trip';
import { AISLES, ROOMS, STARTER_CHORES, STARTER_ITEMS, TIMER_PRESETS } from '../data/starters';
import { fil } from './fil';
import { setLang, t, tDay } from './index';

const SRC = join(__dirname, '..');
// Every screen and component, plus the libraries that write text people see.
const TRANSLATED = ['app', 'components', 'lib/time.ts', 'lib/reminders.ts', 'lib/announce.ts', 'lib/smarthome.ts', 'lib/icsFetch.ts', 'lib/web.ts', 'lib/meals/cooking.ts', 'store/useHome.ts'];

function files(p: string): string[] {
  const full = join(SRC, p);
  return statSync(full).isDirectory() ? readdirSync(full).flatMap((f) => files(join(p, f))) : [full];
}

/** The first argument of each t(...) / tr(...) call, with where it starts and ends. */
function firstArgs(src: string): { text: string; from: number; to: number }[] {
  const out: { text: string; from: number; to: number }[] = [];
  for (const m of src.matchAll(/\btr?\(/g)) {
    let depth = 0;
    let quote: string | null = null;
    let i = m.index! + m[0].length;
    const from = i;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = null;
      } else if (c === "'" || c === '"' || c === '`') quote = c;
      else if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') {
        if (depth === 0) break;
        depth--;
      } else if (c === ',' && depth === 0) break;
    }
    out.push({ text: src.slice(from, i), from, to: i });
  }
  return out;
}

/**
 * Every key the translated code looks up: string literals that are (a branch of)
 * a t(...) / tr(...) call's first argument, plus the labels and titles of option lists.
 */
function keysUsed(): string[] {
  const out = new Set<string>();
  const unescape = (s: string) => s.replace(/\\(.)/g, '$1');
  for (const f of TRANSLATED.flatMap(files)) {
    const src = readFileSync(f, 'utf8');
    for (const { text: arg } of firstArgs(src)) {
      for (const m of arg.matchAll(/(?:^|[(?:])\s*(['"])((?:\\.|(?!\1).)*)\1/g)) out.add(unescape(m[2]));
    }
    if (f.endsWith('.tsx')) for (const m of src.matchAll(/\b(?:label|title): (['"])((?:\\.|(?!\1).)*)\1/g)) out.add(unescape(m[2]));
  }
  out.delete('');
  return [...out];
}

/** Sentences in a screen's props (title={busy ? 'Saving' : 'Save'}) that skip t(). */
function bareProps(): string[] {
  const out: string[] = [];
  for (const f of TRANSLATED.flatMap(files).filter((x) => x.endsWith('.tsx'))) {
    const src = readFileSync(f, 'utf8');
    const args = firstArgs(src);
    for (const m of src.matchAll(/\b(?:label|title|subtitle|hint|placeholder|body|accessibilityLabel)=\{[^{}]*\}/g)) {
      for (const l of m[0].matchAll(/(['"])((?:\\.|(?!\1).)*)\1/g)) {
        const at = m.index! + l.index!;
        if (/[A-Z][a-z]+ [a-z]/.test(l[2]) && !args.some((a) => a.from <= at && at < a.to)) out.push(`${f.slice(SRC.length + 1)}: ${l[2]}`);
      }
    }
  }
  return out;
}

// Names that read the same in both languages.
const AS_IS = new Set(['Google Calendar:', 'Outlook:', 'kcal']);

/** Words written straight into JSX (<Text>Hello</Text>) skip translation. */
function bareText(): string[] {
  const out: string[] = [];
  for (const f of TRANSLATED.flatMap(files).filter((x) => x.endsWith('.tsx'))) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/<(Text|Note|Step|Label)\b[^<>]*?>([^<{]*[A-Za-z]{2}[^<{]*)[<{]/g)) if (!AS_IS.has(m[2].trim())) out.push(`${f.slice(SRC.length + 1)}: ${m[2].trim()}`);
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(() => setLang('en'));

describe('Filipino', () => {
  it('has every phrase the translated screens use', () => {
    const keys = keysUsed();
    expect(keys.length).toBeGreaterThan(100);
    expect(keys.filter((k) => !(k in fil))).toEqual([]);
  });

  it('has no untranslated words written into screens', () => {
    expect(bareText()).toEqual([]);
    expect(bareProps()).toEqual([]);
  });

  it('has every room, aisle, timer and starter', () => {
    const labels = [...ROOMS, ...AISLES, ...TIMER_PRESETS.map((p) => p.label), ...STARTER_CHORES.map((c) => c.name), ...STARTER_ITEMS.map((i) => i.name)];
    expect(labels.filter((k) => !(k in fil))).toEqual([]);
  });

  it('has every questionnaire option, meal and budget word', () => {
    const labels = [
      ...[SHOPS, MEALS, EQUIPMENT, RESTRICTIONS, GOALS, CUISINES, VIBES, ALLERGIES, DISLIKES].flatMap((list) =>
        list.flatMap((x) => ['label' in x ? x.label : '', 'hint' in x ? (x as { hint: string }).hint : ''].filter(Boolean)),
      ),
      ...Object.values(BUDGET_LEVEL).flatMap((b) => [b.label, b.hint]),
      ...Object.values(MEAL_LABEL),
      ...Object.values(SECTION_LABEL),
      ...holidays(2026).map((h) => h.name),
    ];
    expect(labels.filter((k) => !(k in fil))).toEqual([]);
  });

  it('keeps the same placeholders', () => {
    expect(Object.entries(fil).filter(([en, tl]) => placeholders(en).join() !== placeholders(tl).join())).toEqual([]);
  });

  it('switches language and fills placeholders', () => {
    expect(t('{amount} a plate', { amount: '₱55' })).toBe('₱55 a plate');
    setLang('fil');
    expect(t('{amount} a plate', { amount: '₱55' })).toBe('₱55 bawat plato');
    expect(t('Not translated yet')).toBe('Not translated yet');
    expect(tDay('in 3 days')).toBe('sa 3 araw');
    expect(tDay('tomorrow')).toBe('bukas');
  });
});

import { DAY } from '../time';
import { INGREDIENT, Ingredient } from './ingredients';

/**
 * What's in the kitchen from the meal plan: added when a grocery item is ticked off,
 * used up when a dish is cooked, and dropped once it has probably gone off.
 */
export type Stock = Record<string, { qty: number; at: number }>;

const FRAC: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75 };
const CONTAINER = /^(packs?|pakete|bundles?|tali|cans?|lata|tins?|bottles?|bote|bags?|supot|sachets?|trays?|box|boxes|jars?|cartons?|sacks?|sako)\b/;

/**
 * Read an amount back from a grocery note, whether the meal plan wrote it ("1.2 kg",
 * "2 × 155 g can", "6 piraso", "¼ kilo") or a person did ("2 packs", "1/2 kilo", "1 dozen").
 */
export function parseBuy(note: string, ing: Ingredient): number {
  const text = note.trim().toLowerCase();
  const m = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)|^(\d[\d.,]*)?\s*([¼½¾])?/.exec(text)!;
  const n = m[3] ? Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]) : Number((m[4] ?? '0').replace(/,/g, '')) + (FRAC[m[5] ?? ''] ?? 0);
  if (!Number.isFinite(n) || n <= 0) return ing.pack;
  const unit = text.slice(m[0].length).trim();
  if (/^[×x]/.test(unit) || CONTAINER.test(unit)) return n * ing.pack;
  if (ing.unit === 'pc') {
    if (/^(dozen|dosena|doz)\b/.test(unit)) return n * 12;
    return /^(k?g|kilos?|m?l)\b/.test(unit) ? ing.pack : n;
  }
  if (/^(kgs?|kilos?|l|liters?|litro)\b/.test(unit)) return n * 1000;
  if (/^(g|grams?|gramo|ml)\b/.test(unit)) return n;
  // Counted in pieces, but cooked by weight ("3 pcs" of onions): call it one pack.
  if (/^(pcs?|pieces?|piraso)\b/.test(unit)) return ing.pack;
  // A bare number: "2" is two packs, "500" is grams.
  return n < 20 ? n * ing.pack : n;
}

export function addStock(stock: Stock, id: string, qty: number, at: number): Stock {
  const cur = stock[id];
  return { ...stock, [id]: { qty: (cur?.qty ?? 0) + qty, at } };
}

/** Use up what a dish took. Things that run out disappear. */
export function consume(stock: Stock, lines: { id: string; qty: number }[]): Stock {
  const next = { ...stock };
  for (const l of lines) {
    const cur = next[l.id];
    if (!cur) continue;
    const left = cur.qty - l.qty;
    if (left <= (INGREDIENT[l.id]?.unit === 'pc' ? 0.4 : 5)) delete next[l.id];
    else next[l.id] = { ...cur, qty: left };
  }
  return next;
}

/** Days until each item goes off (negative once it has). */
export function daysLeft(stock: Stock, now: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, s] of Object.entries(stock)) {
    const life = INGREDIENT[id]?.life ?? 30;
    out[id] = Math.floor(life - (now - s.at) / DAY);
  }
  return out;
}

/** Items that go off within `within` days (and haven't yet), soonest first. */
export function goingOff(stock: Stock, now: number, within = 3): Record<string, number> {
  const left = daysLeft(stock, now);
  return Object.fromEntries(
    Object.entries(left)
      .filter(([, d]) => d >= 0 && d <= within)
      .sort((a, b) => a[1] - b[1]),
  );
}

/** Ingredient ids still good to cook with. */
export function inKitchen(stock: Stock, now: number): string[] {
  return Object.entries(daysLeft(stock, now))
    .filter(([, d]) => d >= 0)
    .map(([id]) => id);
}

/** Drop what has gone off. */
export function prune(stock: Stock, now: number): Stock {
  const left = daysLeft(stock, now);
  return Object.fromEntries(Object.entries(stock).filter(([id]) => left[id] >= 0));
}

/** Undo one change: ingredients that differ between `before` and `after` go back, the rest stay as they are now. */
export function putBack(stock: Stock, before: Stock, after: Stock): Stock {
  const next = { ...stock };
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[id] === after[id]) continue;
    if (before[id]) next[id] = before[id];
    else delete next[id];
  }
  return next;
}

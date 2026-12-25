import type { AppEvent } from './events';
import type { Chore, Done } from './chores';
import type { Item } from './pantry';

type Rows = { chores: Chore[]; history: Done[]; items: Item[] };

/**
 * One undoable action: the row it changed, as it was, and where it sat. Only that
 * row goes back, so anything else that happened while the "Undo" bar was up (a
 * grocery added, a smart button pressed, an edit synced from another phone) stays.
 */
export type Undo = {
  message: string;
  at: number;
  chore?: { row: Chore; index: number };
  item?: { row: Item; index: number };
  /** The completion this action recorded. */
  done?: { choreId: string; at: number };
  /** What the rest of the app was told, so it can take that back too. */
  event?: AppEvent;
};

/** Puts `row` back in place of its current version, or where it was if it's gone. */
function restore<T extends { id: string }>(rows: T[], { row, index }: { row: T; index: number }, merge: (now: T, was: T) => T): T[] {
  if (rows.some((x) => x.id === row.id)) return rows.map((x) => (x.id === row.id ? merge(x, row) : x));
  return [...rows.slice(0, index), row, ...rows.slice(index)];
}

export function undoChange(s: Rows, u: Undo): Rows {
  const { chore, item, done } = u;
  return {
    // Only what doing or buying it changed: a new name typed since then is kept.
    chores: chore ? restore(s.chores, chore, (now, was) => ({ ...now, lastDone: was.lastDone, snoozedUntil: was.snoozedUntil, turn: was.turn })) : s.chores,
    items: item ? restore(s.items, item, (now, was) => ({ ...now, level: was.level, onList: was.onList, bought: was.bought })) : s.items,
    history: done ? s.history.filter((h) => !(h.choreId === done.choreId && h.at === done.at)) : s.history,
  };
}

import { getLang, t } from '../i18n';
import { DAY, addDays, daysBetween, fmtEvery, startOfDay, weekdayName } from './time';

export type Chore = {
  id: string;
  name: string;
  room: string;
  /** Days between doing it and doing it again; null for a one-off (an errand, a repair). */
  everyDays: number | null;
  minutes: number;
  /** 'out' chores are errands: they show up in the away-from-home reminder, never in calendar gaps. */
  where: 'home' | 'out';
  lastDone: number | null;
  createdAt: number;
  /** "Not today": pushes the due date without counting as done. */
  snoozedUntil: number | null;
  /**
   * Repeats on set days instead of counting from the last time: collection days
   * (weekdays), rent on the 15th (monthDay). `everyDays` then holds about how
   * often that is, so older versions of the app still see a repeating chore.
   */
  on?: FixedDays | null;
  /** Needs a dry day (laundry hung out to dry): waits out rain, and warns before it comes. */
  dry?: boolean;
  /** People who take turns doing it, in order; `turn` is whose turn it is (an index into it). */
  turns?: string[];
  turn?: number;
};

/** Whose turn it is, or null when nobody takes turns. */
export function whoseTurn(c: Pick<Chore, 'turns' | 'turn'>): string | null {
  const n = c.turns?.length ?? 0;
  return n ? c.turns![(((c.turn ?? 0) % n) + n) % n] : null;
}

/** The chore with its turn passed to the next person (done, or swapped). */
export function nextTurn<T extends Pick<Chore, 'turns' | 'turn'>>(c: T): T {
  return c.turns?.length ? { ...c, turn: ((c.turn ?? 0) + 1) % c.turns.length } : c;
}

export type FixedDays = { weekdays: number[] } | { monthDay: number };

/** Whether a set-days chore falls on the day containing `t`. Days past a month's end fall on its last day. */
export function fallsOn(on: FixedDays, t: number): boolean {
  const d = new Date(t);
  if ('weekdays' in on) return on.weekdays.includes(d.getDay());
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getDate() === Math.min(on.monthDay, last);
}

/** About how many days apart a set-days chore comes round. */
export function spacing(on: FixedDays): number {
  return 'weekdays' in on ? Math.max(1, Math.round(7 / Math.max(1, on.weekdays.length))) : 30;
}

const SCAN_DAYS = 62;

/** Done this many days ahead still counts for the coming day (bins out the night before, rent paid early). */
export function earlyGrace(on: FixedDays): number {
  return 'weekdays' in on ? Math.floor(spacing(on) / 2) : 7;
}

/**
 * Set-days chores: the latest day it fell on since it was last done, if that's
 * already come (a missed collection day waits only until the next one), or else
 * the next day it falls on.
 */
function fixedDue(c: Chore, on: FixedDays, now: number): number {
  let from = startOfDay(c.createdAt);
  if (c.lastDone !== null) {
    const done = startOfDay(c.lastDone);
    from = addDays(done, 1);
    // Done a little early (not on one of its days): that counts for the coming day.
    for (let i = 1; !fallsOn(on, done) && i <= earlyGrace(on); i++) {
      if (fallsOn(on, addDays(done, i))) {
        from = addDays(done, i + 1);
        break;
      }
    }
  }
  const today = startOfDay(now);
  let latest: number | null = null;
  for (let d = Math.max(from, addDays(today, -SCAN_DAYS)); d <= today; d = addDays(d, 1)) if (fallsOn(on, d)) latest = d;
  if (latest !== null) return latest;
  let d = Math.max(from, today);
  for (let i = 0; i < SCAN_DAYS && !fallsOn(on, d); i++) d = addDays(d, 1);
  return d;
}

export type Done = {
  choreId: string;
  at: number;
  /** Days late (0 when on time or early). */
  late: number;
  /** Whose turn it was, for chores taken in turns. */
  by?: string;
};

export const isFixed = (c: Chore): c is Chore & { on: FixedDays } =>
  !!c.on && ('weekdays' in c.on ? c.on.weekdays.length > 0 : c.on.monthDay >= 1);

/**
 * When the chore is next due. Repeating chores count from the last time they were
 * actually done, so doing one late moves every later due date too.
 */
export function dueAt(c: Chore, now = Date.now()): number {
  const base = isFixed(c) ? fixedDue(c, c.on, now) : c.everyDays !== null && c.lastDone !== null ? addDays(c.lastDone, c.everyDays) : c.createdAt;
  return c.snoozedUntil !== null && c.snoozedUntil > base ? c.snoozedUntil : base;
}

/**
 * - new: repeating, but never marked done, so there's no real due date yet
 * - overdue / today / soon (next 2 days) / later
 */
export type Status = 'new' | 'overdue' | 'today' | 'soon' | 'later';

export function status(c: Chore, now: number): Status {
  if (c.everyDays !== null && !isFixed(c) && c.lastDone === null && c.snoozedUntil === null) return 'new';
  const d = daysBetween(now, dueAt(c, now));
  if (d < 0) return 'overdue';
  if (d === 0) return 'today';
  if (d <= 2) return 'soon';
  return 'later';
}

/** Whole days past due (0 if not overdue). */
export function daysLate(c: Chore, now: number): number {
  return Math.max(0, daysBetween(dueAt(c, now), now));
}

/**
 * How pressing it is: 1.0 means due today. Repeating chores scale by their own
 * interval, so a daily chore one day late (2.0) outranks a monthly one a day late (~1.03).
 */
export function urgency(c: Chore, now: number): number {
  const s = status(c, now);
  if (s === 'new') return 0.5;
  const span = (isFixed(c) ? spacing(c.on) : (c.everyDays ?? 7)) * DAY;
  const until = startOfDay(dueAt(c, now)) - startOfDay(now);
  return 1 - until / span;
}

/** Chores that should be done today or are late, most pressing first. */
export function dueNow(chores: Chore[], now: number): Chore[] {
  return byUrgency(chores.filter((c) => ['overdue', 'today'].includes(status(c, now))), now);
}

export function byUrgency(chores: Chore[], now: number): Chore[] {
  return [...chores].sort((a, b) => urgency(b, now) - urgency(a, now) || a.minutes - b.minutes);
}

/**
 * The chores and history after marking a chore done at `at`, or null if there's
 * no such chore. One-offs are finished for good; repeating chores restart their interval.
 */
export function withDone(chores: Chore[], history: Done[], id: string, at: number, maxHistory: number): { chores: Chore[]; history: Done[] } | null {
  const c = chores.find((x) => x.id === id);
  if (!c) return null;
  const late = status(c, at) === 'overdue' ? daysLate(c, at) : 0;
  const by = whoseTurn(c);
  return {
    history: [...history, { choreId: id, at, late, ...(by ? { by } : {}) }].slice(-maxHistory),
    chores:
      c.everyDays === null
        ? chores.filter((x) => x.id !== id)
        : chores.map((x) => (x.id === id ? { ...nextTurn(x), lastDone: Math.max(at, x.lastDone ?? 0), snoozedUntil: null } : x)),
  };
}

/** Share of the last `n` completions that were on time. Null with no history. */
export function onTimeRate(history: Done[], choreId: string, n = 10): number | null {
  const mine = history.filter((h) => h.choreId === choreId).slice(-n);
  if (!mine.length) return null;
  return mine.filter((h) => h.late === 0).length / mine.length;
}

/** Consecutive on-time completions, counting back from the most recent. */
export function streak(history: Done[], choreId: string): number {
  const mine = history.filter((h) => h.choreId === choreId);
  let n = 0;
  for (let i = mine.length - 1; i >= 0 && mine[i].late === 0; i--) n++;
  return n;
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

/** "every Tue, Thu, Sat", "every month on the 15th", "every 3 days"... */
export function fmtRepeat(c: Pick<Chore, 'everyDays' | 'on'>): string {
  if (!c.on || !isFixed(c as Chore)) return fmtEvery(c.everyDays);
  if ('weekdays' in c.on) {
    if (c.on.weekdays.length === 7) return fmtEvery(1);
    // Monday first, the way a week reads.
    const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => (c.on as { weekdays: number[] }).weekdays.includes(d)).map(weekdayName);
    return t('every {days}', { days: days.join(', ') });
  }
  const n = c.on.monthDay;
  return t('every month on the {day}', { day: getLang() === 'fil' ? `ika-${n}` : ordinal(n) });
}

export type Recap = { done: number; onTime: number | null; byPerson: { name: string; n: number }[] };

/** The last 7 days: how many chores got done, the share on time, and who did the ones taken in turns. */
export function weekRecap(history: Done[], now: number): Recap {
  // Whole days, through the end of today: screens refresh `now` once a minute, so a
  // chore just marked done is stamped a little after it and still has to count.
  const since = addDays(startOfDay(now), -6);
  const until = addDays(startOfDay(now), 1);
  const week = history.filter((h) => h.at >= since && h.at < until);
  const counts = new Map<string, number>();
  for (const h of week) if (h.by) counts.set(h.by, (counts.get(h.by) ?? 0) + 1);
  return {
    done: week.length,
    onTime: week.length ? week.filter((h) => h.late === 0).length / week.length : null,
    byPerson: [...counts].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)),
  };
}


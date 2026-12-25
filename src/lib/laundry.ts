import { t } from '../i18n';
import { Chore, daysLate, dueAt, status } from './chores';
import type { DayWeather, RainHour } from './meals/weather';
import { MIN, addDays, daysBetween, fmtTime, startOfDay } from './time';

/**
 * Chores that need a dry day: laundry hung out to dry (sampay), airing the
 * mattress, washing the car. On a rainy day they wait for the next dry one; on a
 * dry day before rain they come early; and once the laundry is out, a reminder
 * comes before the rain does.
 */

/** Late this long, a dry-day chore stops waiting for the sun (use the dryer, hang it indoors). */
export const MAX_WAIT_DAYS = 3;
/** How early a dry day before rain pulls a chore forward. */
export const PULL_DAYS = 3;
/** An hour this likely to rain (%), or this wet (mm), means bring it in. */
export const RAIN_PROB = 60;
export const RAIN_HOUR_MM = 0.5;
/** Warn this long before the rain. */
export const RAIN_LEAD = 30 * MIN;

export const isDryDay = (w: DayWeather | undefined) => !!w && !w.rain && !w.storm;

const dayOf = (weather: DayWeather[], t: number) => weather.find((w) => w.date === startOfDay(t));

export type Advice =
  /** Rain today: wait for `until` (null when no dry day is in the forecast). */
  | { kind: 'wait'; until: number | null }
  /** Dry today, rain from `rainFrom` before it's due: do it now. */
  | { kind: 'now'; rainFrom: number };

export function advice(c: Chore, weather: DayWeather[], now: number): Advice | null {
  if (!c.dry) return null;
  const today = dayOf(weather, now);
  if (!today) return null;
  const due = daysBetween(now, dueAt(c, now));
  const s = status(c, now);
  if (!isDryDay(today)) {
    if (s === 'later' || due > 1 || daysLate(c, now) >= MAX_WAIT_DAYS) return null;
    const next = weather.find((w) => w.date > today.date && isDryDay(w));
    return { kind: 'wait', until: next?.date ?? null };
  }
  if (s === 'new' || due < 1 || due > PULL_DAYS) return null;
  // Done today, it isn't due again for a while.
  if (c.lastDone !== null && daysBetween(c.lastDone, now) === 0) return null;
  const wet = weather.find((w) => w.date > today.date && w.date <= startOfDay(dueAt(c, now)) && !isDryDay(w));
  return wet ? { kind: 'now', rainFrom: wet.date } : null;
}

/** Which chores to hold back today and which to bring forward, for free-time suggestions. */
export function weatherPicks(chores: Chore[], weather: DayWeather[], now: number): { hold: Set<string>; early: Set<string> } {
  const hold = new Set<string>();
  const early = new Set<string>();
  for (const c of chores) {
    const a = advice(c, weather, now);
    if (a?.kind === 'wait') hold.add(c.id);
    if (a?.kind === 'now') early.add(c.id);
  }
  return { hold, early };
}

/** The first rainy hour after `from` on the same day, if any. */
export function rainAfter(rain: RainHour[], from: number): RainHour | null {
  const end = addDays(startOfDay(from), 1);
  return rain.find((h) => h.at + 60 * MIN > from && h.at < end && (h.prob >= RAIN_PROB || h.mm >= RAIN_HOUR_MM)) ?? null;
}

export type RainAlert = { id: string; choreId: string; at: number; rainAt: number; title: string; body: string };

/**
 * "Rain around 3:00 PM": for dry-day chores done today (the laundry is out), a
 * reminder before the first rainy hour that's still to come.
 */
export function rainAlerts(chores: Chore[], rain: RainHour[], now: number): RainAlert[] {
  const out: RainAlert[] = [];
  for (const c of chores) {
    if (!c.dry || c.lastDone === null || daysBetween(c.lastDone, now) !== 0) continue;
    const r = rainAfter(rain, Math.max(c.lastDone, now));
    if (!r) continue;
    out.push({
      id: `rain:${c.id}:${startOfDay(now)}`,
      choreId: c.id,
      // Counted from when it was hung out, not from `now`, so the time doesn't keep
      // moving ahead and the same reminder isn't sent again and again.
      at: Math.max(c.lastDone + MIN, r.at - RAIN_LEAD),
      rainAt: r.at,
      title: t('Rain around {time}', { time: fmtTime(r.at, true) }),
      body: t('Bring in what you hung out ({name}).', { name: c.name }),
    });
  }
  return out;
}

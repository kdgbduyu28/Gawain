import { t } from '../i18n';
import { Chore, status, whoseTurn } from './chores';
import { Busy, Gap, Schedule, Suggestion, gapsOn, remindAt, suggest } from './gaps';
import { rainAlerts, weatherPicks } from './laundry';
import type { DayWeather, RainHour } from './meals/weather';
import { Item, runningOutSoon } from './pantry';
import { Clock, MIN, addDays, at, fmtMinutes, fmtTime, startOfDay } from './time';

export type Timer = {
  id: string;
  label: string;
  icon: string;
  startedAt: number;
  /** When it finishes (an estimate until a smart plug reports the real end). */
  endsAt: number;
  /** When a smart plug or hub reported it finished. */
  finishedAt?: number;
  /** Started by a hub that also reports the finish: don't remind at the estimate. */
  waitForFinish?: boolean;
  /** Don't remind before this (a finish heard about just now, a little after it happened). */
  remindFrom?: number;
  /** A Home Assistant switch to turn on at `endsAt` (the rice cooker's smart plug), instead of a "done" reminder. */
  plug?: string;
};

export type Planned = { id: string; title: string; body: string; href: string; at: number };

export type PlanInput = {
  chores: Chore[];
  items: Item[];
  timers: Timer[];
  busy: Busy[];
  schedule: Schedule;
  digest: Clock | null;
  gapNudges: boolean;
  /** The forecast, when there is one: dry-day chores wait out rain, and the laundry gets a rain warning. */
  weather?: DayWeather[];
  rain?: RainHour[];
};

const DIGEST_DAYS = 3;
const NUDGE_DAYS = 2;
const MAX_NUDGES = 6;

export function list(names: string[], max = 3): string {
  const shown = names.slice(0, max);
  const more = names.length - shown.length;
  const joined = shown.length > 1 ? t('{names} and {last}', { names: shown.slice(0, -1).join(', '), last: shown[shown.length - 1] }) : (shown[0] ?? '');
  return more > 0 ? t('{names} and {n} more', { names: shown.join(', '), n: more }) : joined;
}

/** Notification text for one suggestion, e.g. "20 free minutes before Standup". */
export function nudgeText(s: Suggestion): { title: string; body: string } {
  const { gap } = s;
  const names = s.chores.map((c) => {
    const who = whoseTurn(c);
    return `${c.name} (${who ? `${who}, ` : ''}${fmtMinutes(c.minutes)})`;
  });
  const what = s.chores.length === 1 ? `${names[0]}?` : `${list(names)}?`;
  if (gap.next) {
    return {
      title: t('{time} free before {meeting} at {at}', { time: fmtMinutes(gap.minutes), meeting: gap.next.title || t('your next meeting'), at: fmtTime(gap.next.start) }),
      body: what,
    };
  }
  if (gap.work) return { title: t('Quick break?'), body: what };
  return { title: t('Free until {time}', { time: fmtTime(gap.end, true) }), body: t('Good time for {what}', { what: `${what.charAt(0).toLowerCase()}${what.slice(1)}` }) };
}

export function timerText(timer: Timer, busy: Busy[]): { at: number; title: string; body: string } {
  const r = remindAt(Math.max(timer.endsAt, timer.remindFrom ?? 0), busy);
  if (!r.during) return { at: r.at, title: t('{name} is done', { name: timer.label }), body: t('Finished just now.') };
  return {
    at: r.at,
    title: t('{name} is done', { name: timer.label }),
    body: t("It finished at {time} during {meeting}. You're free now.", { time: fmtTime(timer.endsAt), meeting: r.during.title || t('your meeting') }),
  };
}

/** Every notification the current state calls for, keyed by a stable id. */
export function plan(s: PlanInput, now: number): Planned[] {
  const out: Planned[] = [];

  for (const tm of s.timers) {
    // A smart plug switches on right on time, meeting or not.
    if (tm.plug) {
      if (tm.endsAt > now) out.push({ id: `plug:${tm.id}`, title: tm.label, body: t('Switched on through Home Assistant.'), href: '/', at: tm.endsAt });
      continue;
    }
    if (tm.waitForFinish) continue;
    const r = timerText(tm, s.busy);
    if (r.at > now) out.push({ id: `timer:${tm.id}`, title: r.title, body: r.body, href: '/', at: r.at });
  }

  if (s.gapNudges) {
    let n = 0;
    let pending = s.chores;
    for (let d = 0; d < NUDGE_DAYS && n < MAX_NUDGES; d++) {
      const day = startOfDay(addDays(now, d));
      // Plan later days as if today's suggestions get done, so tomorrow suggests something else.
      const gaps: Gap[] = gapsOn(day, s.busy, s.schedule, now, 10).filter((g) => g.start > now + MIN);
      const sugg = suggest(gaps, pending, s.schedule, Math.max(now, day), weatherPicks(pending, s.weather ?? [], Math.max(now, day)));
      for (const sg of sugg.slice(0, MAX_NUDGES - n)) {
        const txt = nudgeText(sg);
        out.push({ id: `gap:${sg.gap.start}:${sg.chores.map((c) => c.id).join('+')}`, ...txt, href: '/', at: sg.gap.start });
        n++;
      }
      const done = new Set(sugg.flatMap((x) => x.chores.map((c) => c.id)));
      pending = pending.filter((c) => !done.has(c.id));
    }
  }

  for (const r of rainAlerts(s.chores, s.rain ?? [], now)) if (r.at > now) out.push({ id: r.id, title: r.title, body: r.body, href: '/', at: r.at });

  if (s.digest) {
    for (let d = 0; d < DIGEST_DAYS; d++) {
      const when = at(addDays(now, d), s.digest);
      if (when <= now) continue;
      const due = s.chores.filter((c) => ['overdue', 'today'].includes(status(c, when)));
      const onList = s.items.filter((i) => i.onList).length;
      const soon = runningOutSoon(s.items, when).length;
      if (!due.length && !onList && !soon) continue;
      const parts: string[] = [];
      if (due.length) parts.push(due.length > 1 ? t('{n} chores due', { n: due.length }) : t('1 chore due'));
      if (onList) parts.push(t('{n} on the grocery list', { n: onList }));
      if (soon) parts.push(t('{n} running low soon', { n: soon }));
      out.push({
        id: `digest:${startOfDay(when)}`,
        title: due.length ? t('Today: {names}', { names: list(due.map((c) => (whoseTurn(c) ? `${c.name} (${whoseTurn(c)})` : c.name))) }) : t('Groceries'),
        body: parts.join(' · '),
        href: '/',
        at: when,
      });
    }
  }
  return out;
}

/** What to say when you leave home or arrive at a store, or null if there's nothing. */
export function awayText(
  where: { kind: 'left-home' } | { kind: 'at-store'; storeId: string; name: string },
  items: Item[],
  chores: Chore[],
  now: number,
): { title: string; body: string } | null {
  const store = where.kind === 'at-store' ? where.storeId : null;
  const list_ = items.filter((i) => i.onList && (store === null || i.store === null || i.store === store));
  const soon = runningOutSoon(items, now).filter((i) => store === null || i.store === null || i.store === store);
  const errands = chores.filter((c) => c.where === 'out' && status(c, now) !== 'later' && status(c, now) !== 'new');
  if (!list_.length && !errands.length && !soon.length) return null;

  const lines: string[] = [];
  if (list_.length) lines.push(list(list_.map((i) => i.name), 4));
  if (soon.length) lines.push(t('Probably running low: {names}', { names: list(soon.map((i) => i.name), 3) }));
  if (errands.length) lines.push(t('Errands: {names}', { names: list(errands.map((c) => c.name), 3) }));
  const count = list_.length ? (list_.length > 1 ? t('{n} items on your list', { n: list_.length }) : t('1 item on your list')) : t('Errands to run');
  const title = where.kind === 'left-home' ? t("You're out. {count}", { count }) : t('At {place}. {count}', { place: where.name, count });
  return { title, body: lines.join('\n') };
}

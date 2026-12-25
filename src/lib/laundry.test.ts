import { describe, expect, it } from 'vitest';
import { Chore } from './chores';
import { Schedule, gapsOn, suggest } from './gaps';
import { MAX_WAIT_DAYS, advice, rainAlerts, weatherPicks } from './laundry';
import { classify, parseRainHours } from './meals/weather';
import { plan } from './reminders';
import { DAY, HOUR, MIN, startOfDay } from './time';

// Monday 2 Nov 2026, 10:00 AM.
const NOW = new Date(2026, 10, 2, 10, 0).getTime();
const day = (d: number) => startOfDay(NOW) + d * DAY;
const dry = (d: number) => classify(day(d), 31, 0, 15, 1);
const wet = (d: number) => classify(day(d), 28, 18, 25, 63);

const SCHED: Schedule = { workDays: [1, 2, 3, 4, 5], workStart: '09:00', workEnd: '18:00', dayStart: '07:00', dayEnd: '22:00', maxWorkChore: 15, buffer: 5 };

function laundry(extra: Partial<Chore> = {}): Chore {
  return { id: 'l', name: 'Do the laundry', room: 'Laundry', everyDays: 4, minutes: 20, where: 'home', lastDone: day(-4), createdAt: day(-30), snoozedUntil: null, dry: true, ...extra };
}

describe('laundry weather', () => {
  it('waits out a rainy day for the next dry one', () => {
    expect(advice(laundry(), [wet(0), wet(1), dry(2)], NOW)).toEqual({ kind: 'wait', until: day(2) });
    expect(advice(laundry(), [wet(0), wet(1), wet(2)], NOW)).toEqual({ kind: 'wait', until: null });
    // Chores that don't need sun, and laundry already very late, don't wait.
    expect(advice(laundry({ dry: false }), [wet(0)], NOW)).toBeNull();
    expect(advice(laundry({ lastDone: day(-4 - MAX_WAIT_DAYS) }), [wet(0), dry(1)], NOW)).toBeNull();
  });

  it('comes early on a dry day before rain', () => {
    // Due Wednesday; rain from Tuesday.
    const c = laundry({ lastDone: day(-2) });
    expect(advice(c, [dry(0), wet(1), wet(2)], NOW)).toEqual({ kind: 'now', rainFrom: day(1) });
    expect(advice(c, [dry(0), dry(1), dry(2)], NOW)).toBeNull();
    // Done today: nothing more to say.
    expect(advice(laundry({ lastDone: NOW - HOUR, everyDays: 1 }), [dry(0), wet(1)], NOW)).toBeNull();
  });

  it('holds and pulls free-time suggestions', () => {
    const gaps = gapsOn(NOW, [], SCHED, NOW, 5);
    const due = laundry();
    const soon = laundry({ id: 'soon', lastDone: day(-2) });
    expect(suggest(gaps, [due], SCHED, NOW, weatherPicks([due], [wet(0), dry(1)], NOW))).toEqual([]);
    expect(suggest(gaps, [due], SCHED, NOW, weatherPicks([due], [dry(0)], NOW)).flatMap((s) => s.chores.map((c) => c.id))).toEqual(['l']);
    expect(suggest(gaps, [soon], SCHED, NOW, weatherPicks([soon], [dry(0), wet(1), wet(2)], NOW)).flatMap((s) => s.chores.map((c) => c.id))).toEqual(['soon']);
  });

  it('warns before rain once the laundry is out', () => {
    const rain = parseRainHours({
      hourly: {
        time: ['2026-11-02T13:00', '2026-11-02T14:00', '2026-11-02T15:00', '2026-11-03T09:00'],
        precipitation_probability: [20, 40, 75, 90],
        precipitation: [0, 0.1, 2, 4],
      },
    });
    const out = laundry({ lastDone: NOW - 30 * MIN });
    const [a] = rainAlerts([out], rain, NOW);
    expect(a.rainAt).toBe(new Date(2026, 10, 2, 15, 0).getTime());
    expect(a.at).toBe(new Date(2026, 10, 2, 14, 30).getTime());
    expect(a.title).toBe('Rain around 3:00 PM');
    // Not hung out today, or no rain left today: no alert.
    expect(rainAlerts([laundry()], rain, NOW)).toEqual([]);
    expect(rainAlerts([out], rain, new Date(2026, 10, 2, 16, 30).getTime())).toEqual([]);
    // And it's part of the notification plan.
    const planned = plan({ chores: [out], items: [], timers: [], busy: [], schedule: SCHED, digest: null, gapNudges: false, rain }, NOW);
    expect(planned.map((p) => p.id)).toEqual([a.id]);
    // Once it has gone off (2:30 PM), it isn't planned again, though the app still shows it.
    const later = new Date(2026, 10, 2, 14, 40).getTime();
    expect(plan({ chores: [out], items: [], timers: [], busy: [], schedule: SCHED, digest: null, gapNudges: false, rain }, later)).toEqual([]);
    expect(rainAlerts([out], rain, later)).toHaveLength(1);
    // Hung out with rain minutes away: one reminder, a minute after.
    expect(rainAlerts([laundry({ lastDone: later })], rain, later)[0].at).toBe(later + MIN);
  });
});

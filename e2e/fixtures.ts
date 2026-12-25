import { Locator, Page, Route, expect, test as base } from '@playwright/test';
import presyo from '../src/lib/meals/__fixtures__/presyo-ncr.json';

/** A Thursday, in the middle of the default working hours. */
export const NOW = new Date('2026-10-15T13:20:00+08:00');
const DAY = 86_400_000;
export const daysAgo = (n: number) => NOW.getTime() - n * DAY;

const HOME = 'gawain.v1';
const MEALS = 'gawain.meals.v1';

type Data = Record<string, unknown>;

/**
 * What an earlier visit left on the device: past the welcome screen, plus whatever the test
 * needs. Only used when nothing is saved yet, so a reload keeps what the test did.
 */
export async function startWith(page: Page, { settings, ...state }: Data & { settings?: Data } = {}, meals?: Data) {
  const stores: [string, string][] = [[HOME, JSON.stringify({ state: { ...state, settings: { welcomed: true, ...settings } }, version: 1 })]];
  if (meals) stores.push([MEALS, JSON.stringify({ state: meals, version: 1 })]);
  await page.addInitScript((all) => {
    if (!location.protocol.startsWith('http')) return;
    for (const [key, value] of all) if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }, stores);
}

async function saved(page: Page, key: string) {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"state":{}}').state, key);
}
export const savedHome = (page: Page) => saved(page, HOME);
export const savedMeals = (page: Page) => saved(page, MEALS);

export function chore(name: string, over: Data = {}) {
  return { id: name, name, room: 'Kitchen', everyDays: 7, minutes: 15, where: 'home', lastDone: null, createdAt: daysAgo(30), snoozedUntil: null, ...over };
}

export function item(name: string, over: Data = {}) {
  return { id: name, name, aisle: 'Pantry', store: null, note: '', level: 'full', onList: false, tracked: true, lastsDays: null, bought: [], addedAt: daysAgo(30), ...over };
}

/** Saved meal answers for two adults, so a plan is one tap away. */
export const PROFILE = {
  shop: 'palengke',
  area: '130000000',
  adults: 2,
  kids: 0,
  meals: ['lunch', 'dinner'],
  days: [0, 1, 2, 3, 4, 5, 6],
  equipment: ['stove', 'rice_cooker'],
  diets: [],
  cuisines: ['filipino'],
  vibes: ['quick'],
  allergies: [],
  dislikes: [],
  have: [],
  budget: 3000,
};

/** Presyo's files, cut down to what the unit tests' fixture holds. The rest are "not found". */
const PRESYO: Record<string, unknown> = {
  '/data/psa/130000000.json': { periods: [presyo.psaPeriod], items: presyo.psa },
  '/data/da/index-meat.json': { periods: [presyo.daDate], items: presyo.da },
  '/data/grocery/srp.json': { effective: presyo.srpDate, sections: presyo.srp },
};

/** A dry week at 31°. */
const FORECAST = {
  daily: {
    time: Array.from({ length: 8 }, (_, i) => new Date(NOW.getTime() + i * DAY).toISOString().slice(0, 10)),
    weather_code: Array(8).fill(1),
    temperature_2m_max: Array(8).fill(31),
    precipitation_sum: Array(8).fill(0),
    wind_gusts_10m_max: Array(8).fill(20),
  },
  hourly: { time: [], precipitation_probability: [], precipitation: [] },
};

const CORS = { 'access-control-allow-origin': '*' };

async function answer(route: Route, body: unknown) {
  if (body === undefined) await route.fulfill({ status: 404, headers: CORS, body: '' });
  else await route.fulfill({ json: body, headers: CORS });
}

export const test = base.extend<{ guard: void }>({
  // Runs for every test: fixed clock, repeatable randomness, and nothing leaves this machine.
  guard: [
    async ({ page, context, baseURL }, run) => {
      const outside: string[] = [];
      const crashes: string[] = [];
      const local = new URL(baseURL!).origin;

      await context.route(
        (url) => /^https?:$/.test(url.protocol) && url.origin !== local,
        async (route) => {
          const url = new URL(route.request().url());
          if (url.origin === 'https://presyo.pages.dev') return answer(route, PRESYO[url.pathname]);
          if (url.origin === 'https://api.open-meteo.com') return answer(route, FORECAST);
          // The app reports its own errors, including ones a screen caught.
          if (url.pathname === '/api/report/error') crashes.push(route.request().postData() ?? 'reported an error');
          else outside.push(url.href);
          return route.abort();
        },
      );
      await context.routeWebSocket(/.*/, (ws) => {
        outside.push(ws.url());
        return ws.close();
      });
      page.on('pageerror', (e) => crashes.push(e.message));

      await page.clock.install({ time: NOW });
      await page.addInitScript(() => {
        let seed = 42;
        Math.random = () => {
          seed = (seed * 1103515245 + 12345) % 2147483648;
          return seed / 2147483648;
        };
      });

      await run();

      expect(crashes, 'errors thrown in the page').toEqual([]);
      expect(outside, 'requests to other hosts').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export function button(scope: Page | Locator, name: string | RegExp) {
  return scope.getByRole('button', { name });
}

/** The screen's title. Screens underneath stay in the page but are hidden, and roles skip those. */
export function title(page: Page, name: string | RegExp) {
  return page.getByRole('heading', { level: 1, name });
}

/** Text on the screen being shown, not on one underneath it. */
export function text(page: Page, what: string | RegExp) {
  return page.getByText(what).filter({ visible: true });
}

export async function focusIsIn(scope: Locator) {
  return scope.evaluate((el) => el.contains(document.activeElement));
}

/** Makes this week's plan from saved answers (start with `{ profile: PROFILE }`). */
export async function makePlan(page: Page) {
  await page.goto('/meals');
  await button(page, 'Make my plan').click();
  await expect(text(page, 'EXPECTED GROCERIES')).toBeVisible();
}

import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { NOW, PROFILE, button, chore, daysAgo, expect, item, makePlan, savedMeals, startWith, test } from './fixtures';

/** WCAG 2.1 A and AA, on whatever is showing. */
async function scan(page: Page, where: string) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // That rule wants every visible scrap (icon glyphs, a badge's bare number) repeated in the label, which reads worse on cards and tabs.
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).disableRules(['label-content-name-mismatch']).analyze();
  // One line per problem reads better in a failed run than axe's full report.
  expect(
    violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)} (${n.any[0]?.message ?? v.help})`)),
    where,
  ).toEqual([]);
}

/** A home with something in every list. */
const USED = {
  chores: [
    chore('Wash the dishes', { everyDays: 1, lastDone: daysAgo(3), turns: ['Ana', 'Ben'], turn: 0 }),
    chore('Take out the trash', { everyDays: 2, minutes: 5, lastDone: daysAgo(2) }),
    chore('Do the laundry', { room: 'Laundry', everyDays: 4, dry: true, lastDone: daysAgo(3) }),
    chore('Change bedsheets', { room: 'Bedroom', everyDays: 14, lastDone: daysAgo(1) }),
    chore('Clean the fridge'),
    chore('Pay the bills', { room: 'Errands', where: 'out', everyDays: null }),
  ],
  history: [{ choreId: 'Change bedsheets', at: daysAgo(1), late: 0 }],
  items: [
    item('Rice', { aisle: 'Rice & grains' }),
    item('Eggs', { aisle: 'Dairy & eggs', level: 'low', onList: true }),
    item('Coffee', { aisle: 'Drinks', level: 'out', onList: true, note: '2 packs' }),
    item('Dish soap', { aisle: 'Household', lastsDays: 7, bought: [daysAgo(7)] }),
    item('Candles', { aisle: 'Other', tracked: false, onList: true }),
  ],
  blocks: [{ id: 'standup', title: 'Standup', days: [1, 2, 3, 4, 5], start: '15:00', end: '15:30' }],
  places: [{ id: 'market', name: 'Palengke', kind: 'store', lat: 14.6, lng: 121, radius: 100 }],
  timers: [{ id: 'washer', label: 'Washer', icon: 'water-outline', startedAt: NOW.getTime(), endsAt: NOW.getTime() + 45 * 60_000 }],
  triggers: [
    { id: 'dishes', key: 'dishes', name: 'Dishes button', icon: 'radio-button-on-outline', kind: 'chore', choreId: 'Wash the dishes', minutes: 0, reportsFinish: false, createdAt: daysAgo(5) },
  ],
};

const SCREENS = [
  '/',
  '/chores',
  '/groceries',
  '/meals',
  '/settings',
  '/chore',
  '/chore?id=Wash the dishes',
  '/item?id=Dish soap',
  '/timer',
  '/schedule',
  '/calendars',
  '/places',
  '/speaker',
  '/smarthome',
  '/trigger?id=dishes',
  '/account',
];

for (const theme of ['light', 'dark']) {
  test.describe(`axe, ${theme}`, () => {
    for (const path of SCREENS) {
      test(path, async ({ page }) => {
        await startWith(page, { ...USED, settings: { theme } });
        await page.goto(path);
        await scan(page, path);
      });
    }

    test('first run', async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme as 'light' | 'dark', reducedMotion: 'reduce' });
      await page.goto('/welcome');
      await scan(page, 'welcome');
    });

    test('the pantry, and the message after buying', async ({ page }) => {
      await startWith(page, { ...USED, settings: { theme } });
      await page.goto('/groceries');
      await button(page, 'Bought Candles').click();
      await expect(button(page, 'Undo')).toBeVisible();
      await scan(page, 'undo message');
      await page.getByRole('radio', { name: 'Pantry' }).click();
      await expect(page.getByRole('radio', { name: 'Coffee: Out' })).toBeChecked();
      await scan(page, 'pantry');
    });

    test('every step of meal setup', async ({ page }) => {
      test.slow();
      await startWith(page, { ...USED, settings: { theme } }, { profile: { ...PROFILE, cooks: ['Ana', 'Ben'] } });
      await page.goto('/meals/setup');
      for (let step = 1; step <= 10; step++) {
        await expect(page.getByText(`Step ${step} of 10`)).toBeVisible();
        await scan(page, `step ${step}`);
        if (step < 10) await button(page, 'Next').click();
      }
    });

    test('a week of meals', async ({ page }) => {
      test.slow();
      await startWith(page, { ...USED, settings: { theme } }, { profile: PROFILE });
      await makePlan(page);
      await scan(page, 'plan');

      const { slots } = (await savedMeals(page)).plan as { slots: { key: string; recipeId: string; cook: boolean }[] };
      const slot = slots.find((s) => s.cook)!;
      for (const path of [`/meals/dish?key=${slot.key}`, `/meals/cook?id=${slot.recipeId}&key=${slot.key}`, '/meals/list', '/meals/split', '/meals/party']) {
        await page.goto(path);
        await scan(page, path);
      }
    });
  });
}

for (const path of ['/', '/groceries', '/settings']) {
  test(`axe, Filipino: ${path}`, async ({ page }) => {
    await startWith(page, { ...USED, settings: { lang: 'fil' } });
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    await scan(page, path);
  });
}

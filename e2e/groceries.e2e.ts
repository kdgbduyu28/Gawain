import { button, expect, item, savedHome, startWith, test } from './fixtures';

test('a pantry item running low goes on the list, and buying it fills it up', async ({ page }) => {
  await startWith(page, { items: [item('Rice', { aisle: 'Rice & grains' })] });
  await page.goto('/groceries');
  await expect(page.getByRole('heading', { name: 'The list is empty' })).toBeVisible();

  await page.getByRole('radio', { name: 'Pantry' }).click();
  const levels = page.getByRole('radiogroup', { name: 'Rice' });
  await expect(levels.getByRole('radio', { name: 'Rice: Plenty' })).toBeChecked();
  await levels.getByRole('radio', { name: 'Rice: Low' }).click();
  await expect(levels.getByRole('radio', { name: 'Rice: Low' })).toBeChecked();
  await expect(page.getByTestId('tab-groceries')).toHaveAccessibleName('Groceries, 1 on the list');

  await page.getByRole('radio', { name: 'Shopping list' }).click();
  await button(page, 'Bought Rice').click();
  await expect(page.getByRole('heading', { name: 'The list is empty' })).toBeVisible();

  await page.getByRole('radio', { name: 'Pantry' }).click();
  await expect(levels.getByRole('radio', { name: 'Rice: Plenty' })).toBeChecked();
  expect((await savedHome(page)).items[0].bought).toHaveLength(1);
});

test('type in a one-off item, buy it, and it is gone', async ({ page }) => {
  await startWith(page);
  await page.goto('/groceries');
  const box = page.getByRole('textbox', { name: /^Add an item/ });
  await box.fill('Calamansi');
  await box.press('Enter');
  await expect(box).toHaveValue('');
  await button(page, 'Bought Calamansi').click();
  await expect(page.getByRole('heading', { name: 'The list is empty' })).toBeVisible();
  await expect.poll(async () => (await savedHome(page)).items).toEqual([]);
});

test('undoing a purchase leaves later changes alone', async ({ page }) => {
  await startWith(page, { items: [item('Coffee', { level: 'out', onList: true })] });
  await page.goto('/groceries');
  await button(page, 'Bought Coffee').click();
  const box = page.getByRole('textbox', { name: /^Add an item/ });
  await box.fill('Candles');
  await box.press('Enter');
  await button(page, 'Undo').click();
  await expect(button(page, 'Bought Coffee')).toBeVisible();
  await expect(button(page, 'Bought Candles')).toBeVisible();
});

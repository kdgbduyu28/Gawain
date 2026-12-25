import { button, expect, savedHome, test, title } from './fixtures';

test('first run: pick chores and pantry items, and it only asks once', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL('/welcome');
  await expect(title(page, 'Gawain')).toBeVisible();

  await expect(page.getByRole('checkbox', { name: /^Wash the dishes/ })).toBeChecked();
  await page.getByRole('checkbox', { name: /^Vacuum/ }).click();
  await page.getByRole('checkbox', { name: 'Milk' }).click();
  await button(page, 'Start with 8 chores and 9 pantry items').click();

  await expect(title(page, 'Good afternoon')).toBeVisible();
  const home = await savedHome(page);
  expect(home.chores).toHaveLength(8);
  expect(home.items).toHaveLength(9);

  await page.goto('/');
  await expect(title(page, 'Good afternoon')).toBeVisible();
  await expect(page).toHaveURL('/');
});

test('first run in Filipino saves the starter chores in Filipino', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Filipino' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
  await button(page, 'Magsimula sa 7 gawain at 8 item sa pantry').click();

  await expect(title(page, 'Magandang hapon')).toBeVisible();
  const names = (await savedHome(page)).chores.map((c: { name: string }) => c.name);
  expect(names).toContain('Maghugas ng pinggan');
});

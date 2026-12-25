import { expect, startWith, test, title } from './fixtures';

test('switching to Filipino changes the page and its language, and survives a reload', async ({ page }) => {
  await startWith(page);
  await page.goto('/settings');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('radio', { name: 'Filipino' }).click();
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(page.getByTestId('tab-groceries')).toHaveAccessibleName('Pamilihan');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    await expect(page.getByRole('radio', { name: 'Filipino' })).toBeChecked();
  }
});

test('dark mode changes the colors and survives a reload', async ({ page }) => {
  await startWith(page);
  await page.goto('/settings');
  await expect(title(page, 'Settings')).toHaveCSS('color', 'rgb(28, 33, 30)');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(title(page, 'Settings')).toHaveCSS('color', 'rgb(238, 241, 238)');
  await page.reload();
  await expect(title(page, 'Settings')).toHaveCSS('color', 'rgb(238, 241, 238)');
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
});

test('the theme follows the device until one is picked', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await startWith(page);
  await page.goto('/settings');
  await expect(title(page, 'Settings')).toHaveCSS('color', 'rgb(238, 241, 238)');
  await page.getByRole('radio', { name: 'Light' }).click();
  await expect(title(page, 'Settings')).toHaveCSS('color', 'rgb(28, 33, 30)');
});

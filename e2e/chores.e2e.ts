import { button, chore, daysAgo, expect, focusIsIn, savedHome, startWith, test, text, title } from './fixtures';

test('add a one-off chore, mark it done, and undo', async ({ page }) => {
  await startWith(page);
  await page.goto('/chores');
  await expect(page).toHaveTitle('Chores · Gawain');
  await button(page, 'Add chore').click();

  const form = page.getByRole('dialog', { name: 'New chore' });
  await expect(form.getByRole('textbox', { name: 'What' })).toBeFocused();
  await expect(button(form, 'Save')).toBeDisabled();
  await form.getByRole('textbox', { name: 'What' }).fill('Test the smoke alarm');
  await form.getByRole('radiogroup', { name: 'Repeats' }).getByRole('radio', { name: 'Just once' }).click();
  await button(form, 'Save').click();
  await expect(form).toHaveCount(0);

  const done = button(page, 'Mark Test the smoke alarm done');
  await done.click();
  await expect(done).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Test the smoke alarm done' })).toHaveCount(1);

  await button(page, 'Undo').click();
  await expect(done).toBeVisible();
  await page.reload();
  await expect(done).toBeVisible();
  expect((await savedHome(page)).history).toEqual([]);
});

test('a late chore moves on from the day it is done', async ({ page }) => {
  await startWith(page, { chores: [chore('Clean the stove', { lastDone: daysAgo(10) })] });
  await page.goto('/chores');
  await expect(page.getByRole('heading', { name: 'Late' })).toBeVisible();
  await button(page, 'Mark Clean the stove done').click();
  // Weekly, done today: next Thursday, not three days ago plus a week.
  await expect(page.getByRole('heading', { name: 'Later' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Late', exact: true })).toHaveCount(0);
});

test('editing a chore still shows its details after a reload', async ({ page }) => {
  await startWith(page, { chores: [chore('Clean the stove', { minutes: 30 })] });
  await page.goto('/chores');
  await button(page, /^Clean the stove/).click();
  const form = page.getByRole('dialog', { name: 'Edit chore' });
  await expect(form).toBeVisible();

  await page.reload();
  const name = form.getByRole('textbox', { name: 'What' });
  await expect(name).toHaveValue('Clean the stove');
  await expect(form.getByRole('radio', { name: '30 min' })).toBeChecked();
  await name.fill('Clean the oven');
  await button(form, 'Save').click();
  await expect.poll(async () => (await savedHome(page)).chores.map((c: { name: string }) => c.name)).toEqual(['Clean the oven']);
});

test('the chore form works from the keyboard', async ({ page }) => {
  await startWith(page);
  await page.goto('/chores');
  const opener = button(page, 'Add chore');
  await opener.focus();
  await page.keyboard.press('Enter');
  const form = page.getByRole('dialog', { name: 'New chore' });
  const name = form.getByRole('textbox', { name: 'What' });
  await expect(name).toBeFocused();

  // Back past the first control and round to the last, then forward again: never out of the form.
  for (const key of ['Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Tab', 'Tab', 'Tab']) {
    await page.keyboard.press(key);
    expect(await focusIsIn(form), key).toBe(true);
  }

  const daily = form.getByRole('radio', { name: 'Daily' });
  await daily.focus();
  await page.keyboard.press('Space');
  await expect(daily).toBeChecked();
  await expect(form.getByRole('radio', { name: 'Weekly' })).not.toBeChecked();

  // Something was changed, so Escape leaves the form alone.
  await name.fill('Water the plants');
  await page.keyboard.press('Escape');
  await expect(name).toHaveValue('Water the plants');

  await button(form, 'Back').click();
  await expect(form).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('Escape closes an untouched form and returns to the button that opened it', async ({ page }) => {
  await startWith(page);
  await page.goto('/chores');
  const opener = button(page, 'Add chore');
  await opener.focus();
  await page.keyboard.press('Enter');
  const form = page.getByRole('dialog', { name: 'New chore' });
  await expect(form).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('start an appliance timer', async ({ page }) => {
  await startWith(page);
  await page.goto('/');
  await button(page, 'Other…').click();
  const form = page.getByRole('dialog', { name: 'Start a timer' });
  await form.getByRole('radio', { name: 'Rice cooker' }).click();
  await expect(form.getByRole('textbox', { name: 'Minutes' })).toHaveValue('30');
  await button(form, 'Start').click();
  await expect(text(page, /^Rice cooker · .* left$/)).toBeVisible();
});

test('deleting the meeting being edited clears the form', async ({ page }) => {
  await startWith(page, { blocks: [{ id: 'standup', title: 'Standup', days: [1, 2, 3, 4, 5], start: '15:00', end: '15:30' }] });
  await page.goto('/schedule');
  await expect(title(page, 'Work schedule')).toBeVisible();
  const name = page.getByRole('textbox', { name: 'Name' });
  await button(page, /^Standup/).click();
  await expect(name).toHaveValue('Standup');
  await button(page, 'Delete Standup').click();
  await expect(name).toHaveValue('');
  await expect(text(page, 'Add a meeting')).toBeVisible();
});

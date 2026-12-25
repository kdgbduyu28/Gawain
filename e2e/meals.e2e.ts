import { PROFILE, button, expect, makePlan, savedHome, savedMeals, startWith, test, text, title } from './fixtures';

test('answer the questions, get a plan, and send its shopping to Groceries', async ({ page }) => {
  await startWith(page);
  await page.goto('/meals');
  await button(page, 'Start').click();
  await expect(title(page, 'Where you shop')).toBeFocused();

  await button(page, 'Next').click();
  await expect(title(page, 'Household')).toBeFocused();
  await button(page, 'More kids').click();
  for (let step = 3; step <= 10; step++) {
    await button(page, 'Next').click();
    await expect(text(page, `Step ${step} of 10`)).toBeVisible();
  }
  await page.getByRole('textbox', { name: 'Weekly budget in pesos' }).fill('4000');
  await button(page, 'Make my plan').click();

  await expect(text(page, 'EXPECTED GROCERIES')).toBeVisible();
  await expect(text(page, '₱4,000').first()).toBeVisible();
  await expect(text(page, /priced from government data/)).toBeVisible();
  expect((await savedMeals(page)).profile).toMatchObject({ adults: 2, kids: 1, budget: 4000 });

  await button(page, 'Grocery list').click();
  await expect(title(page, 'Grocery list')).toBeVisible();
  await button(page, 'Add to my shopping list').click();
  const said = page.getByRole('status').filter({ hasText: /^Added \d+ items to Groceries/ });
  await expect(said).toHaveCount(1);
  const added = Number(/\d+/.exec((await said.textContent()) ?? '')?.[0]);
  expect(added).toBeGreaterThan(0);

  await button(page, 'Open Groceries').click();
  await expect(title(page, 'Groceries')).toBeVisible();
  await expect(button(page, /^Bought /)).toHaveCount(added);
});

test('swap a dish', async ({ page }) => {
  await startWith(page, {}, { profile: PROFILE });
  await makePlan(page);
  const before = (await savedMeals(page)).plan.slots.map((s: { recipeId: string }) => s.recipeId);

  await button(page, /^Lunch/).first().click();
  const dish = page.getByRole('heading', { level: 1 });
  await expect(page.getByRole('heading', { name: 'Swap for something else' })).toBeVisible();
  const old = (await dish.textContent()) ?? '';
  await button(page, /(less|more)\)$/).first().click();
  await expect(dish).not.toHaveText(old);
  await expect.poll(async () => (await savedMeals(page)).plan.slots.map((s: { recipeId: string }) => s.recipeId)).not.toEqual(before);
});

test('without Presyo it plans on estimated prices and says so', async ({ page }) => {
  await page.route('https://presyo.pages.dev/**', (route) => route.abort());
  await startWith(page, {}, { profile: PROFILE });
  await makePlan(page);
  await expect(text(page, "Couldn't reach Presyo, so these are estimated prices.")).toBeVisible();
});

test('opening a dish moves the focus to its title, and Back returns it', async ({ page }) => {
  await startWith(page, {}, { profile: PROFILE });
  await makePlan(page);
  const slot = button(page, /^Lunch/).first();
  await slot.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Ingredients' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await button(page, 'Back').click();
  await expect(title(page, 'Meals')).toBeVisible();
  await expect(slot).toBeFocused();
});

test('cook mode moves one step per key press', async ({ page }) => {
  await startWith(page, {}, { profile: PROFILE });
  await page.goto('/meals/cook?id=tinola');
  await expect(title(page, 'Chicken tinola')).toBeVisible();
  await expect(text(page, 'Get ready')).toBeVisible();
  await button(page, 'Next').focus();
  await page.keyboard.press('Space');
  await expect(text(page, 'Step 1 of 4')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(text(page, 'Step 2 of 4')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(text(page, 'Step 1 of 4')).toBeVisible();
});

test('a reload in the middle of setup keeps the saved answers', async ({ page }) => {
  await startWith(page, {}, { profile: { ...PROFILE, adults: 5 } });
  await page.goto('/meals/setup');
  await button(page, 'Next').click();
  await page.reload();
  await expect(title(page, 'Where you shop')).toBeVisible();
  await button(page, 'Next').click();
  await expect(title(page, 'Household')).toBeVisible();
  await expect(text(page, /^5$/)).toBeVisible();
  expect((await savedHome(page)).settings.welcomed).toBe(true);
});

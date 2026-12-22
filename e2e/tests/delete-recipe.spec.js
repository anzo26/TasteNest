import { expect, test } from '@playwright/test';
import { loginAsAuthor } from '../helpers/auth.js';
import { createRecipe } from '../helpers/recipes.js';

test('Avtor prekliče brisanje, nato potrdi izbris lastnega recepta', async ({ page }) => {
  await loginAsAuthor(page);
  const title = await createRecipe(page);

  const recipeLink = page.getByRole('link', { name: title, exact: true });
  const deleteButton = page.getByRole('button', {
    name: `Izbriši ${title}`,
    exact: true,
  });
  const dialog = page.getByRole('dialog');

  await expect(recipeLink).toBeVisible();
  const recipePath = await recipeLink.getAttribute('href');
  expect(recipePath).toMatch(/^\/recepti\/[^/]+$/);

  // Po preklicu recept ostane na seznamu.
  await deleteButton.click();
  await expect(dialog).toContainText(title);
  await dialog.getByRole('button', { name: 'Prekliči', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(recipeLink).toBeVisible();

  // Potrditev velja za recept, prikazan v dialogu.
  await deleteButton.click();
  await expect(dialog).toContainText(title);
  await dialog.getByRole('button', { name: 'Izbriši', exact: true }).click();

  await expect(page.getByRole('status')).toHaveText(`Recept »${title}« je izbrisan.`);
  await expect(recipeLink).toHaveCount(0);

  // Ponovni obisk stare povezave sproži novo branje recepta iz API-ja.
  await page.goto(recipePath);
  await expect(page.getByRole('heading', {
    name: 'Recept ne obstaja',
    exact: true,
  })).toBeVisible();
});
import { test, expect } from '@playwright/test';
import { loginAsAuthor } from '../helpers/auth.js';
import { createRecipe } from '../helpers/recipes.js';

test('Avtor ustvari in objavi recept, ki ostane dostopen po osvežitvi', async ({ page }) => {
  // 1. Prijava avtorja
  await loginAsAuthor(page);

  // 2. Ustvarjanje in objava recepta
  const title = await createRecipe(page);

  // 3. Preverjanje recepta med lastnimi recepti
  const recipe = page.getByRole('link', {
    name: title,
    exact: true,
  });

  await expect(recipe).toBeVisible();

  // 4. Odpri podrobnosti recepta
  await recipe.click();

  await expect(
    page.getByRole('heading', { name: title })
  ).toBeVisible();

  // 5. Osveži stran
  await page.reload();

  // 6. Preveri shranjene podatke objavljenega recepta
  await expect(
    page.getByRole('heading', { name: title })
  ).toBeVisible();

  await expect(
    page.getByText('Testni recept za preverjanje E2E.')
  ).toBeVisible();

  await expect(page.getByText('400 g testenine')).toBeVisible();
  await expect(page.getByText('200 g paradižnik')).toBeVisible();

  await expect(page.getByText('Skuhaj testenine.')).toBeVisible();
  await expect(page.getByText('Dodaj paradižnik.')).toBeVisible();
});
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { login } from '../helpers/auth.js';

test('Uporabnik najde recept, ga shrani med priljubljene in nato odstrani', async ({ page }) => {
  const email = `e2e-favorites-${randomUUID()}@example.com`;
  const password = process.env.E2E_DEMO_PASSWORD;
  if (!password) throw new Error('E2E_DEMO_PASSWORD ni nastavljen.');

  const recipeLink = page.getByRole('link', {
    name: 'Odpri recept Palačinke',
    exact: true,
  });
  const favoritesLink = page.getByRole('link', {
    name: 'Priljubljeni recepti',
    exact: true,
  });
  const addButton = page.getByRole('button', { name: 'Dodaj med priljubljene' });
  const removeButton = page.getByRole('button', { name: 'Odstrani iz priljubljenih' });

  // Pripravi uporabnika z lastnim praznim seznamom.
  await page.goto('/registracija');
  await page.getByLabel('Ime', { exact: true }).fill('E2E Priljubljeni');
  await page.getByLabel('E-naslov').fill(email);
  await page.getByLabel('Geslo').fill(password);
  await page.getByRole('button', { name: 'Ustvari račun' }).click();
  await expect(page.getByRole('link', { name: 'Na prijavo' })).toBeVisible();

  await login(page, email);

  // Poišči objavljen recept in ga dodaj med priljubljene.
  await page.getByRole('searchbox', { name: 'Iskanje po nazivu' }).fill('Palačinke');
  await page.getByRole('button', { name: 'Išči', exact: true }).click();
  await recipeLink.click();
  await addButton.click();
  await expect(removeButton).toHaveAttribute('aria-pressed', 'true');

  await favoritesLink.click();
  await expect(recipeLink).toBeVisible();

  // TasteNest ob osvežitvi izgubi sejo. Ponovna prijava preveri trajnost zapisa.
  await page.reload();
  await expect(page).toHaveURL(/\/prijava$/);
  await page.getByLabel('E-naslov').fill(email);
  await page.getByLabel('Geslo').fill(password);
  await page.getByRole('button', { name: 'Prijava', exact: true }).click();

  await expect(page).toHaveURL(/\/priljubljeni$/);
  await recipeLink.click();

  // Odstrani recept in preveri seznam po ponovnem nalaganju podatkov.
  await removeButton.click();
  await expect(addButton).toHaveAttribute('aria-pressed', 'false');
  await favoritesLink.click();

  await expect(page.getByText('Še nimate priljubljenih receptov', {
    exact: true,
  })).toBeVisible();
  await expect(recipeLink).toHaveCount(0);
});
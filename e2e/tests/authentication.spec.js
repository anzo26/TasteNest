import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('Uporabnik se registrira, prijavi in odjavi', async ({ page }) => {
  const name = 'E2E Uporabnik';
  const email = `e2e-${randomUUID()}@example.com`;
  const password = `Test-${randomUUID()}`;

  // 1. Odpri začetno stran
  await page.goto('/');

  // 2. Odpri registracijo
  await page.getByRole('link', { name: 'Registracija' }).click();

  await expect(page).toHaveURL(/\/registracija$/);

  // 3. Izpolni registracijski obrazec
  await page.getByLabel('Ime', { exact: true }).fill(name);
  await page.getByLabel('E-naslov').fill(email);
  await page.getByLabel('Geslo').fill(password);

  await page.getByRole('button', { name: 'Ustvari račun' }).click();

  // 4. Preveri uspešno registracijo
  await expect(
    page.getByRole('link', { name: 'Na prijavo' })
  ).toBeVisible();

  await page.getByRole('link', { name: 'Na prijavo' }).click();

  // 5. Prijavi uporabnika
  await page.getByLabel('E-naslov').fill(email);
  await page.getByLabel('Geslo').fill(password);

  await page.getByRole('button', { name: 'Prijava' }).click();

  // 6. Preveri uspešno prijavo
  await expect(page.getByText(name, { exact: true })).toBeVisible();

  await expect(
    page.getByRole('link', { name: 'Priljubljeni recepti' })
  ).toBeVisible();

  // 7. Odjavi uporabnika
  await page.getByRole('button', { name: 'Odjava' }).click();

  // 8. Preveri končno stanje
  await expect(
    page.getByRole('link', { name: 'Prijava', exact: true })
  ).toBeVisible();

  await expect(
    page.getByRole('button', { name: 'Odjava' })
  ).not.toBeVisible();

  await expect(
    page.getByRole('link', { name: 'Priljubljeni recepti' })
  ).not.toBeVisible();
});
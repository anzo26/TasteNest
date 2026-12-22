import { expect } from '@playwright/test';

export async function login(page, email) {
  const password = process.env.E2E_DEMO_PASSWORD;

  if (!password) {
    throw new Error('E2E_DEMO_PASSWORD ni nastavljen.');
  }

  await page.goto('/prijava');

  await page.getByLabel('E-naslov').fill(email);
  await page.getByLabel('Geslo').fill(password);

  await page.getByRole('button', { name: 'Prijava' }).click();

  await expect(
    page.getByRole('button', { name: 'Odjava' })
  ).toBeVisible();
}

export async function loginAsAuthor(page) {
  await login(page, 'avtor@tastenest.local');
}

export async function loginAsUser(page) {
  await login(page, 'uporabnik@tastenest.local');
}
import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export async function createRecipe(page) {
  const title = `E2E Testenine ${randomUUID()}`;

  await page.getByRole('link', { name: 'Moji recepti' }).click();

  await page.getByRole('link', { name: 'Nov recept' }).click();

  await expect(page).toHaveURL(/\/recepti\/nov$/);

  // Osnovni podatki
  await page.getByLabel('Naslov', { exact: true }).fill(title);

  await page.getByLabel('Kratek opis').fill(
    'Testni recept za preverjanje E2E.'
  );

  await page.getByLabel('Kategorija').selectOption({
    label: 'Glavne jedi',
  });

  await page.getByLabel('Čas priprave (min)').fill('30');
  await page.getByLabel('Število porcij').fill('4');

  // Prva sestavina
  await page.getByLabel('Sestavina 1').selectOption({
    label: 'testenine',
  });

  await page.getByLabel('Količina 1').fill('400');
  await page.getByLabel('Enota 1').selectOption('g');

  // Druga sestavina
  await page.getByRole('button', {
    name: 'Dodaj sestavino',
  }).click();

  await page.getByLabel('Sestavina 2').selectOption({
    label: 'paradižnik',
  });

  await page.getByLabel('Količina 2').fill('200');
  await page.getByLabel('Enota 2').selectOption('g');

  // Postopek priprave
  await page.getByLabel('Postopek').fill(
    'Skuhaj testenine.\nDodaj paradižnik.'
  );

  // Objava recepta
  await page.getByRole('button', {
    name: 'Objavi recept',
  }).click();

  await expect(page).toHaveURL(/\/moji-recepti$/);

  await expect(
    page.getByText(`Recept »${title}« je objavljen.`)
  ).toBeVisible();

  return title;
}
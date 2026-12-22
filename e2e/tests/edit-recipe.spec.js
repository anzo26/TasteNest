import { test, expect } from '@playwright/test';
import { loginAsAuthor } from '../helpers/auth.js';
import { createRecipe } from '../helpers/recipes.js';

test('Avtor uredi recept in preveri shranjene spremembe', async ({ page }) => {
    // 1. Prijava avtorja
    await loginAsAuthor(page);

    // 2. Ustvarjanje testnega recepta
    const originalTitle = await createRecipe(page);
    const updatedTitle = `${originalTitle} - urejen`;
    const updatedDescription = 'Posodobljen opis testnega recepta.';

    // 3. Odpiranje obrazca za urejanje
    await page.getByRole('link', {
        name: `Uredi ${originalTitle}`,
        exact: true,
    }).click();

    await expect(page).toHaveURL(/\/recepti\/[^/]+\/uredi$/);

    // 4. Preverjanje obstoječih podatkov
    await expect(
        page.getByLabel('Naslov', { exact: true })
    ).toHaveValue(originalTitle);

    const pastaRow = page.locator('.ingredient-row').filter({
        has: page.locator('option:checked').filter({ hasText: /^testenine$/ }),
    });

    const pastaQuantity = pastaRow.getByRole('textbox', { name: /^Količina / });
    await expect(pastaQuantity).toHaveValue('400');

    // 5. Spreminjanje podatkov
    await page.getByLabel('Naslov', { exact: true }).fill(updatedTitle);
await page.getByLabel('Kratek opis').fill(updatedDescription);
await page.getByLabel('Čas priprave (min)').fill('45');
await pastaQuantity.fill('600');

    // 6. Shranjevanje sprememb
    await page.getByRole('button', {
        name: 'Shrani spremembe',
    }).click();

    await expect(page).toHaveURL(/\/moji-recepti$/);

    // 7. Preverjanje uspešnega shranjevanja
    await expect(
        page.getByText(`Recept »${updatedTitle}« je posodobljen.`)
    ).toBeVisible();

    await expect(
        page.getByRole('link', {
            name: originalTitle,
            exact: true,
        })
    ).not.toBeVisible();

    // 8. Odpiranje posodobljenega recepta
    await page.getByRole('link', {
        name: updatedTitle,
        exact: true,
    }).click();

    await expect(
        page.getByRole('heading', { name: updatedTitle })
    ).toBeVisible();

    // 9. Osvežitev strani
    await page.reload();

    await expect(page.getByText('200 g paradižnik', { exact: true })).toBeVisible();

    // 10. Preverjanje trajnosti sprememb
    await expect(
        page.getByRole('heading', { name: updatedTitle })
    ).toBeVisible();

    await expect(
        page.getByText(updatedDescription)
    ).toBeVisible();

    await expect(
        page.getByText('600 g testenine')
    ).toBeVisible();

    await expect(
        page.getByText('400 g testenine')
    ).not.toBeVisible();

    await expect(page.getByText(/^Avtor:/)).toContainText('45 min');
});
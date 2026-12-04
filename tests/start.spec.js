import { test, expect } from '@playwright/test';

test('Startseite laedt', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page).toHaveTitle(/Truckify/);
});

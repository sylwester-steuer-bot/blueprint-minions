import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-03T10:00:00Z'));
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
});

test('formularz zachowuje wygląd poza dozwoloną zmianą etykiety US-01', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/formularz/');
  const button = page.locator('#submit-claim');
  await expect(button).toBeEnabled();
  await expect(button).toHaveText(/^Zgłoś szkodęę?$/);
  // US-01 explicitly permits this text change. Compare all remaining pixels,
  // including the button's dimensions, color, position and the rest of the form.
  // The actual edited source text is independently checked by the agent policy.
  await button.evaluate(element => { element.textContent = 'Zgłoś szkodę'; });
  await page.mouse.move(0,0);
  await expect(page).toHaveScreenshot('form.png', { fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('walidacja, lokalne potwierdzenie i brak wysyłania szkody pozostają sprawne', async ({ page }) => {
  const writes = [];
  page.on('request', request => { if (!['GET','HEAD'].includes(request.method())) writes.push(request.url()); });
  await page.goto('/formularz/');
  await expect(page.locator('#submit-claim')).toBeEnabled();
  await page.locator('#submit-claim').click();
  expect(await page.locator('#claim-form').evaluate(form => form.checkValidity())).toBe(false);
  await expect(page.locator('#form-status')).toBeHidden();
  await page.locator('#policy-number').fill('POL/DEMO/01');
  await page.locator('#client-name').fill('Jan Testowy');
  await page.locator('#email').fill('demo@example.invalid');
  await page.locator('#claim-type').selectOption('property');
  await page.locator('#incident-date').fill('2026-01-02');
  await page.locator('#description').fill('Testowy opis zdarzenia przygotowany wyłącznie do demonstracji.');
  await page.locator('#submit-claim').click();
  await expect(page.locator('#form-status')).toBeVisible();
  await expect(page.locator('#form-status')).toContainText('Zgłoszenie nie zostało wysłane ani zapisane.');
  expect(writes).toEqual([]);
});

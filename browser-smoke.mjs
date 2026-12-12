import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl = process.env.AUVRON_BASE_URL ?? 'http://127.0.0.1:8000';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const pageErrors = [];
const failedLocalResponses = [];

page.on('pageerror', error => pageErrors.push(error.message));
page.on('response', response => {
  if (response.url().startsWith(baseUrl) && response.status() >= 400) {
    failedLocalResponses.push({ url: response.url(), status: response.status() });
  }
});

try {
  const response = await page.goto(baseUrl, { waitUntil: 'networkidle' });
  assert.equal(response?.status(), 200, 'homepage should return HTTP 200');
  assert.equal(await page.title(), 'AUVRON Autonomy Lab');

  const logoLoaded = await page.locator('.brand-mark').evaluate(img => img.complete && img.naturalWidth > 0);
  assert.equal(logoLoaded, true, 'brand logo should load');
  assert.equal(await page.locator('#simCanvas').count(), 1, 'simulation canvas should exist');
  assert.equal(await page.locator('#speedChart').count(), 1, 'telemetry canvas should exist');

  await page.locator('#runBtn').click();
  await page.waitForFunction(() => document.querySelector('#systemMode')?.textContent === 'SIMULATION');
  await page.waitForFunction(() => document.querySelector('#runStatus')?.textContent === 'RUNNING');
  await page.waitForTimeout(1200);
  const elapsed = await page.locator('#elapsedValue').textContent();
  assert.notEqual(elapsed, '00:00', 'simulation clock should advance');

  await page.locator('#runBtn').click();
  await page.waitForFunction(() => document.querySelector('#runStatus')?.textContent === 'PAUSED');

  await page.locator('#scenarioSelect').selectOption('urban');
  assert.match(await page.locator('#scenarioDescription').textContent(), /pedestrian|crossing/i);
  await page.locator('#runBtn').click();
  await page.waitForFunction(() => document.querySelector('#systemMode')?.textContent === 'SIMULATION');
  await page.locator('#runBtn').click();

  await page.locator('#scenarioSelect').selectOption('blocked');
  assert.match(await page.locator('#scenarioDescription').textContent(), /obstruction|blocked|lane/i);

  await page.locator('#scenarioSelect').selectOption('dense');
  assert.match(await page.locator('#scenarioDescription').textContent(), /traffic|actors|gaps/i);

  assert.deepEqual(failedLocalResponses, [], 'all same-origin assets should load');
  assert.deepEqual(pageErrors, [], 'browser should report no uncaught JavaScript errors');

  console.log('Browser smoke test passed: page loaded, logo/assets loaded, canvases initialized, simulation started and paused, scenario selector worked, no uncaught JS errors.');
} finally {
  await browser.close();
}

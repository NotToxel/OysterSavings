// Run against npm run dev, or a static server serving public/ after npm run build.
import { chromium, expect } from 'playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const baseUrl = process.env.OYSTER_TEST_URL ?? 'http://127.0.0.1:5174/';
const artifacts = process.env.OYSTER_TEST_ARTIFACT_DIR;
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  // No live fares are needed for these navigation checks.
  await context.route('https://api.tfl.gov.uk/**', route => route.fulfill({ json: [] }));
  await page.goto(baseUrl);
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link')).toHaveText(['Overview', 'Planner', 'Help']);
  await page.evaluate(() => { window.navigationTestMarker = true; });
  const homeHeading = page.locator('main h1');
  await homeHeading.click();
  await expect(homeHeading).toHaveCSS('outline-style', 'none');
  const example = page.getByRole('region', { name: 'See how the comparison works' });
  await expect(example).not.toBeInViewport();
  await page.getByRole('link', { name: 'See a sample analysis' }).click();
  await expect(example.getByRole('heading', { name: 'See how the comparison works' })).toBeInViewport();
  assert.ok(await example.evaluate(el => el.getBoundingClientRect().top >= document.querySelector('.top-bar').getBoundingClientRect().bottom));
  await page.getByRole('link', { name: 'Open journey planner' }).click();
  await expect(page).toHaveURL(new URL('planner/', baseUrl).href);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page.locator('main h1')).toHaveCSS('outline-style', 'none');
  await nav.getByRole('link', { name: 'Overview' }).click();
  await nav.getByRole('link', { name: 'Planner', exact: true }).click();
  await expect(page).toHaveURL(new URL('planner/', baseUrl).href);
  assert.equal(await page.evaluate(() => window.navigationTestMarker), true, 'navigation must preserve the document');
  await nav.getByRole('link', { name: 'Help', exact: true }).click();
  await expect(page).toHaveURL(new URL('help/', baseUrl).href);
  await page.goBack();
  await expect(page).toHaveURL(new URL('planner/', baseUrl).href);
  await page.goForward();
  await expect(page).toHaveURL(new URL('help/', baseUrl).href);

  for (const [hash, path] of [['home', ''], ['analysis', ''], ['compare', ''], ['planner', 'planner/'], ['faq', 'help/']]) {
    await page.goto(new URL(`#${hash}`, baseUrl).href);
    await expect(page).toHaveURL(new URL(path, baseUrl).href);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(page.locator('main h1')).toBeVisible();
  }
  for (const path of ['analysis/', 'compare/', 'planner/', 'help/']) {
    const response = await page.goto(new URL(path, baseUrl).href);
    assert.equal(response.status(), 200, `direct visit to ${path}`);
    await expect(page).toHaveURL(new URL(['analysis/', 'compare/'].includes(path) ? '' : path, baseUrl).href);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(page.locator('main h1')).toBeVisible();
    await page.reload();
    await expect(page.locator('main h1')).toBeVisible();
  }
  // Section anchors should not be mistaken for legacy routes.
  await page.goto(new URL('#upload-journey-history', baseUrl).href);
  await expect(page).toHaveURL(new URL('#upload-journey-history', baseUrl).href);

  await nav.getByRole('link', { name: 'Overview', exact: true }).click();
  await page.route('https://api.tfl.gov.uk/StopPoint/910GBARNES/FareTo/910GWATRLMN?passengerType=Adult', route =>
    route.fulfill({ json: [{ rows: [{
      passengerType: 'Adult',
      routeDescription: 'Default route',
      endDate: '2030-12-31T23:59:59',
      ticketsAvailable: [
        { cost: '3.70', ticketType: { description: 'Pay as you go' }, ticketTime: { description: 'Off-peak' } },
        { cost: '4.60', ticketType: { description: 'Pay as you go' }, ticketTime: { description: 'Peak' } },
      ],
    }] }] })
  );
  await page.getByText('Check a single fare', { exact: true }).click();
  const fareResult = page.locator('.fare-result');
  const from = page.getByRole('combobox', { name: 'From', exact: true });
  const to = page.getByRole('combobox', { name: 'To', exact: true });
  await from.fill('Barnes');
  await from.press('ArrowDown');
  await from.press('Enter');
  await to.fill('London Waterloo');
  await page.getByRole('option').filter({ has: page.getByText('London Waterloo', { exact: true }) }).click();
  await page.getByRole('button', { name: 'Check fare', exact: true }).click();
  await expect(fareResult.getByText('£4.60', { exact: true })).toBeVisible();
  await expect(fareResult.getByText('£3.70', { exact: true })).toBeVisible();
  await to.fill('Barnes');
  await to.press('ArrowDown');
  await to.press('Enter');
  await expect(fareResult.getByText('£4.60', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Check fare', exact: true }).click();
  await expect(fareResult.getByText('Choose two different stations for this journey.')).toBeVisible();

  await page.getByRole('button', { name: 'Try sample analysis', exact: true }).click();
  await page.getByRole('button', { name: /Load Sarah/ }).click();
  await expect(page).toHaveURL(new URL('analysis/', baseUrl).href);
  await expect(page.locator('.demo-banner')).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Analysis', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Compare', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '🚆 Journeys', exact: true }).click();
  const filters = page.getByRole('group', { name: 'Filter journeys' });
  const capFilter = filters.getByRole('button', { name: /^Cap Hit/ });
  const capCount = Number(await capFilter.locator('.pill-count').textContent());
  assert.ok(capCount > 0, 'the demo should include capped journeys');
  await capFilter.click();
  await expect(capFilter).toHaveAttribute('aria-pressed', 'true');
  const journeyTable = page.getByRole('region', { name: 'Journey history table' });
  await expect(journeyTable.locator('tbody tr')).toHaveCount(capCount);
  await expect(journeyTable.getByText('Cap Hit', { exact: true })).toHaveCount(capCount);
  const chargeHeading = journeyTable.getByRole('columnheader', { name: 'Charge' });
  await chargeHeading.getByRole('button').press('Enter');
  await expect(chargeHeading).toHaveAttribute('aria-sort', 'ascending');
  await chargeHeading.getByRole('button').press('Space');
  await expect(chargeHeading).toHaveAttribute('aria-sort', 'descending');
  const journeySearch = page.getByRole('searchbox', { name: 'Search journeys' });
  await journeySearch.fill('no-such-journey-fixture');
  await expect(page.getByRole('heading', { name: 'No matching journeys' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(journeySearch).toBeFocused();
  await expect(capFilter).toHaveAttribute('aria-pressed', 'false');
  await expect(journeyTable.locator('tbody tr').first()).toBeVisible();
  await nav.getByRole('link', { name: 'Compare', exact: true }).click();
  await expect(nav.getByRole('link', { name: 'Analysis', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Compare', exact: true })).toBeVisible();
  await expect(page.locator('.demo-banner')).toBeVisible();
  const period = page.getByRole('group', { name: 'Comparison period' });
  await period.getByRole('button', { name: '1 Week' }).press('Enter');
  await expect(period.getByRole('button', { name: '1 Week' })).toHaveAttribute('aria-pressed', 'true');
  const recommendation = page.getByRole('region', { name: 'Your ticket recommendation' });
  await expect(recommendation.getByText(/£.* per week/).first()).toBeVisible();
  const products = page.getByRole('group', { name: 'Products to display' });
  for (const chip of await products.getByRole('button').all()) await chip.click();
  await expect(page.getByText('Select a product above to show its costs in the chart.')).toBeVisible();
  await expect(recommendation).toBeVisible();
  await products.getByRole('button', { name: 'PAYG (Adult)', exact: true }).click();
  await expect(page.getByRole('img', { name: /Product costs per week by zone/ })).toBeVisible();
  await nav.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  await page.getByRole('link', { name: /Journey Analysis/ }).click();
  await expect(page).toHaveURL(new URL('analysis/', baseUrl).href);
  const sharedPage = await context.newPage();
  await sharedPage.goto(page.url());
  await expect(sharedPage).toHaveURL(new URL('', baseUrl).href);
  await expect(sharedPage.getByRole('navigation').getByRole('link')).toHaveText(['Overview', 'Planner', 'Help']);
  await sharedPage.close();
  await page.getByRole('button', { name: /Exit Demo/ }).click();
  await expect(page).toHaveURL(new URL('', baseUrl).href);
  await expect(page.locator('.demo-banner')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try sample analysis', exact: true }).click();
  await page.getByRole('button', { name: /Load Sarah/ }).click();
  await expect(page).toHaveURL(new URL('analysis/', baseUrl).href);
  await page.reload();
  await expect(page).toHaveURL(new URL('', baseUrl).href);
  await expect(nav.getByRole('link')).toHaveText(['Overview', 'Planner', 'Help']);

  if (artifacts) await mkdir(artifacts, { recursive: true });
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const label of ['Overview', 'Planner', 'Help']) {
      await nav.getByRole('link', { name: label, exact: true }).click();
      await expect(nav.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('main h1')).toBeVisible();
      assert.ok(await nav.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `nav overflows at ${width}px`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label} overflows at ${width}px`);
    }
    if (artifacts && [1440, 390].includes(width)) {
      await nav.getByRole('link', { name: 'Overview', exact: true }).click();
      await expect(nav.getByRole('link', { name: 'Overview', exact: true })).toHaveAttribute('aria-current', 'page');
      await page.screenshot({ path: `${artifacts}/navigation-${width}.png`, animations: 'disabled' });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await nav.getByRole('link', { name: 'Overview', exact: true }).click();
  await page.getByRole('button', { name: 'Import journey history', exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: 'navigation-fixture.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Date,Start Time,Journey/Action,Charge\n17-Oct-2026,08:00,Bus journey route 1,1.75'),
  });
  await page.getByRole('button', { name: /See my recommendation/ }).click();
  await expect(page).toHaveURL(new URL('analysis/', baseUrl).href);
  await expect(nav.getByRole('link', { name: 'Analysis', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Compare', exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(nav.getByRole('link')).toHaveText(['Overview', 'Analysis', 'Compare', 'Planner', 'Help']);
    await expect.poll(() => nav.evaluate(el => el.scrollWidth <= el.clientWidth + 1), { message: `loaded nav overflows at ${width}px` }).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: /Import new history/ }).click();
  await expect(nav.getByRole('link')).toHaveText(['Overview', 'Planner', 'Help']);
  assert.deepEqual(errors, []);
  console.log(`Navigation checks passed: ${baseUrl} (routes, history, legacy links, sample data, refresh privacy, 4 viewport widths)`);
} finally {
  await browser.close();
}

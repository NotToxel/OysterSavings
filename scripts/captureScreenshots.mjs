import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const outputDir = path.join(projectRoot, 'static/images/readme');
const desktop = { width: 1440, height: 1000 };

async function launchBrowser() {
  for (const channel of ['msedge', 'chrome', undefined]) {
    try {
      return await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
    } catch (error) {
      if (!channel) throw error;
    }
  }
}

async function capture() {
  let server;
  let browser;
  // Stage the complete set so a failed capture preserves the published images.
  const stagingDir = await fs.mkdtemp(path.join(projectRoot, '.screenshots-'));
  const captured = [];
  const errors = [];
  try {
    server = await createServer({
      server: { host: '127.0.0.1', port: 0 },
      optimizeDeps: { include: ['chart.js', 'papaparse'] },
    });
    await server.listen();
    const baseUrl = server.resolvedUrls.local[0];
    console.log(`[INFO] Capturing from ${baseUrl}`);
    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: desktop, deviceScaleFactor: 1, colorScheme: 'dark',
      locale: 'en-GB', timezoneId: 'Europe/London', reducedMotion: 'reduce',
    });
    // Only built-in demo profiles, in a fresh context without personal storage.
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(baseUrl).origin || url.hostname === 'api.tfl.gov.uk') {
        return route.continue();
      }
      errors.push(`Unexpected external request: ${url.origin}`);
      return route.abort();
    });
    page.setDefaultTimeout(15000);

    async function settle() {
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.card-switching-overlay, .loading-overlay').waitFor({ state: 'hidden' });
      // Allow Chart.js and route transitions to finish rendering.
      await page.waitForTimeout(1000);
    }

    async function shot(name, { target, focus, fullPage = false } = {}) {
      // Omit the demo notice only in documentation captures; restore it for UI actions.
      const screenshotStyle = await page.addStyleTag({ content: '.demo-banner { display: none !important; }' });
      try {
        await settle();
        assert.equal(await page.locator('.demo-banner:visible').count(), 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          `Horizontal page overflow in ${name}`);
        await page.evaluate(() => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        });
        if (focus) {
          await focus.evaluate(element => window.scrollTo(0,
            element.getBoundingClientRect().top + scrollY
            - document.querySelector('.top-bar').getBoundingClientRect().height - 16));
        } else if (!target) await page.evaluate(() => window.scrollTo(0, 0));
        await page.mouse.move(0, 0);
        const options = { path: path.join(stagingDir, name), animations: 'disabled' };
        if (target) await target.screenshot(options);
        else await page.screenshot({ ...options, fullPage });
        captured.push(name);
        console.log(`[${captured.length}] ${name}`);
      } finally {
        await screenshotStyle.evaluate(element => element.remove());
      }
    }

    async function nav(name, heading) {
      await page.getByRole('navigation', { name: 'Main navigation', exact: true })
        .getByRole('link', { name, exact: true }).click();
      await page.getByRole('heading', { name: heading, exact: true }).waitFor();
    }

    async function tab(name) {
      await page.locator('.tab-btn').filter({ hasText: name }).click();
      await page.locator('.tab-btn.active').filter({ hasText: name }).waitFor();
    }

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Import journey history', exact: true }).waitFor();
    await shot('oystersavings_landing.png');

    await page.getByRole('button', { name: 'Import journey history', exact: true }).click();
    await page.locator('#upload-journey-history').waitFor();
    await shot('history_upload.png', { target: page.locator('#upload-journey-history') });
    await page.getByRole('button', { name: 'Need your CSV? Export guide', exact: true }).click();
    await page.getByRole('heading', { name: '1. Sign in to your TfL Account', exact: true }).waitFor();
    await shot('walkthrough_active.png');
    await page.getByRole('button', { name: 'Back to Start' }).click();
    await page.getByRole('button', { name: 'Try sample analysis', exact: true }).click();
    await page.getByRole('button', { name: /Load Sarah's Log/ }).waitFor();
    await shot('demo_profiles.png');
    await page.getByRole('button', { name: /Load Sarah's Log/ }).click();
    await page.getByRole('heading', { name: 'Journey Analysis', exact: true }).waitFor();
    await tab('Insights');
    await shot('analysis_tab.png');
    await shot('analysis_insights.png', { focus: page.locator('.tab-nav') });
    await tab('Discounted Fares');
    await page.locator('#fare-type-select').selectOption('railcard');
    await shot('analysis_savings.png', { focus: page.locator('.tab-nav') });
    await tab('Cap Analysis');
    await shot('analysis_caps.png', { focus: page.locator('.tab-nav') });
    await tab('Journeys');
    await page.locator('.data-table tbody tr').first().waitFor();
    await shot('analysis_journeys.png', { focus: page.locator('.tab-nav') });
    await nav('Overview', 'Dashboard');
    await shot('dashboard_overview.png');

    await nav('Compare', 'Product Comparison');
    await tab('1 Week');
    await shot('compare_tab.png');
    await tab('1 Month');
    await shot('compare_monthly.png', { fullPage: true });

    await nav('Planner', 'Journey Planner');
    await page.locator('#sel-fare-type').selectOption('railcard');
    // Use the app's current calendar month rather than stale fixed dates.
    const start = await page.locator('#plan-start').inputValue();
    const [year, month] = start.split('-').map(Number);
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    await page.locator('#plan-start').fill(`${monthPrefix}-01`);
    await page.locator('#plan-start').dispatchEvent('change');
    await page.locator('#plan-end').fill(`${monthPrefix}-${new Date(year, month, 0).getDate()}`);
    await page.locator('#plan-end').dispatchEvent('change');
    await page.locator('.pattern-card button').first().waitFor();
    let imports = 0;
    while (await page.locator('.pattern-card button').count()) {
      assert.ok(imports++ < 10, 'Detected routines did not disappear after import');
      await page.locator('.pattern-card button').first().click();
    }
    assert.ok(imports > 0, 'No detected routines were imported');
    await page.locator('.day-spend-details').first().waitFor();
    // Bus setup works locally and does not require a live station fare quote.
    await page.locator('.calendar-cell').filter({ has: page.locator('.day-number', { hasText: /^15$/ }) }).click();
    await page.getByRole('dialog', { name: 'Add travel routine or journey', exact: true }).waitFor();
    await page.locator('#modal-rule-name').fill('Weekend bus trip');
    await page.getByRole('button', { name: 'Bus / Tram (Flat Fare)' }).click();
    await shot('planner_journey_setup.png');
    await page.locator('.modal-footer .btn-primary').click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.locator('.forecast-summary').waitFor();
    await shot('planner_tab.png');
    await shot('planner_calendar.png', { target: page.locator('.calendar-grid') });
    // Responsive rendering remains checked without publishing mobile screenshots.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: '📅 Calendar', exact: true }).click();
    await page.locator('.planning-period').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Horizontal page overflow in the mobile planner');
    await page.setViewportSize(desktop);
    await page.getByRole('button', { name: 'Exit Demo' }).click();
    await page.getByRole('button', { name: 'Try sample analysis', exact: true }).click();
    await page.getByRole('button', { name: /Load Alex's Log/ }).click();
    await page.getByRole('heading', { name: 'Journey Analysis', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Combined', exact: true }).click();
    await shot('analysis_multiple_cards.png');

    assert.deepEqual(errors, [], 'Browser errors occurred during capture');
    await fs.mkdir(outputDir, { recursive: true });
    for (const name of captured) await fs.copyFile(path.join(stagingDir, name), path.join(outputDir, name));
    console.log(`[DONE] Saved ${captured.length} screenshots to static/images/readme/`);
  } finally {
    if (browser) await browser.close();
    if (server) await server.close();
    assert.equal(path.dirname(path.resolve(stagingDir)), path.resolve(projectRoot));
    assert.ok(path.basename(stagingDir).startsWith('.screenshots-'));
    await fs.rm(stagingDir, { recursive: true, force: true });
  }
}

capture().catch(error => {
  console.error('[ERROR] Screenshot generation failed:', error);
  process.exitCode = 1;
});

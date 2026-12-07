// Run against npm run dev. All TfL responses below are controlled test fixtures.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
const baseUrl = process.env.OYSTER_TEST_URL ?? 'http://localhost:5173/';
const artifacts = process.env.OYSTER_TEST_ARTIFACT_DIR;

async function chooseOption(page, id, label) {
  await page.locator(`#${id}`).selectOption({ label });
}

async function enterJourneyDate(page, date) {
  await page.locator('#modal-journey-date').click();
  const entry = page.locator('#modal-journey-date-entry');
  await entry.fill(date);
  await entry.press('Enter');
}

async function setup(returnPeak = 4.6, returnOffPeak = 3.7, selectTube = false, { oneOff = false, staleRailcardQuote = false, hasTouch = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, hasTouch });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(2026, 9, 17, 12));
  const errors = [];
  const directions = new Set();
  const railcardRequests = new Set();
  if (staleRailcardQuote) {
    await page.addInitScript(() => {
      localStorage.setItem('oystersavings_selected_fare_type', 'railcard');
      localStorage.setItem('oystersavings_station_fare_cache', JSON.stringify({
        lastUpdated: Date.now(),
        entries: {
          '910GBARNES-940GZZLUWLO-railcard': {
            peak: 6.60, offPeak: 3.55, basePeak: 6.60, baseOffPeak: 5.40,
            fromStation: '910GBARNES', toStation: '940GZZLUWLO',
            fetchedAt: Date.now(), validUntil: Date.now() + 86400000,
            isFromApi: true, passengerTypeMatched: false,
            options: [
              { peak: 6.60, offPeak: 3.55, routeDescription: 'Default Route' },
              { peak: 6.50, offPeak: 3.55, routeDescription: 'Changing between National Rail and London Underground at Vauxhall' },
            ],
          },
        },
      }));
    });
  }
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://api.tfl.gov.uk/StopPoint/**/FareTo/**', async route => {
    const url = route.request().url();
    const passengerType = new URL(url).searchParams.get('passengerType');
    if (passengerType === 'Railcard') railcardRequests.add(new URL(url).pathname);
    const reverse = /(?:910GWATRLMN|940GZZLUWLO)\/FareTo\/910GBARNES/.test(url);
    directions.add(reverse ? 'return' : 'outbound');
    const tube = selectTube && url.includes('940GZZLUWLO');
    const peak = tube ? 6.6 : reverse ? returnPeak : 4.6;
    const offPeak = passengerType === 'Railcard' ? (tube ? 3.55 : 2.45) : tube ? 5.4 : reverse ? returnOffPeak : 3.7;
    await route.fulfill({ json: [{ rows: [{ passengerType, routeDescription: 'Default route', endDate: '2030-12-31T23:59:59', ticketsAvailable: [
      { cost: String(offPeak), ticketType: { description: 'Pay as you go' }, ticketTime: { type: 'Off Peak', description: 'At all other times including public holidays.' } },
      { cost: String(peak), ticketType: { description: 'Pay as you go' }, ticketTime: { type: 'Peak', description: 'Monday to Friday from 0630 to 0930 and from 1600 to 1900.' } },
    ] }] }] });
  });
  await page.goto(new URL('#planner', baseUrl).href);
  if (oneOff) {
    await page.locator('.sidebar-section').filter({ hasText: 'One-off Journeys' })
      .getByRole('button', { name: '+ Add', exact: true }).click();
    await page.locator('#modal-rule-name').fill('Commute');
    if (!staleRailcardQuote) await page.getByText('Add Return Journey', { exact: true }).click();
  } else {
    await page.getByRole('button', { name: 'Set up my commute', exact: true }).click();
  }
  await page.locator('#modal-origin-station').fill('Barnes');
  await page.locator('#modal-origin-station').press('ArrowDown');
  assert.equal(await page.locator('#modal-origin-station').getAttribute('aria-activedescendant'), 'modal-origin-station-option-0');
  await page.locator('#modal-origin-station').press('Enter');
  await page.locator('#modal-dest-station').fill(selectTube ? 'Waterloo' : 'London Waterloo');
  await page.locator('#modal-dest-station').press('Enter');
  await page.locator('.fare-leg-breakdown').waitFor();
  return { page, errors, directions, railcardRequests };
}

async function savedRule(page) {
  return page.evaluate(() => ['oystersavings_advanced_recurrence_rules', 'oystersavings_recurrence_rules']
    .flatMap(key => JSON.parse(localStorage.getItem(key) ?? '[]')).find(rule => rule.name === 'Commute'));
}

try {
  const { page, errors, directions } = await setup(4.6, 3.7, false, { hasTouch: true });
  const total = page.locator('.estimated-total-row strong');
  await total.filter({ hasText: '£9.20' }).waitFor();
  assert.ok(directions.has('outbound') && directions.has('return'));
  const legs = page.locator('.fare-leg-breakdown > div');
  assert.match(await legs.nth(1).innerText(), /Z1 → Z3.*16:00-19:00.*Peak/);
  await chooseOption(page, 'modal-time-period', '09:31 - 15:59');
  assert.equal(await total.innerText(), '£8.30');
  await chooseOption(page, 'modal-time-period', '16:00 - 19:00');
  assert.equal(await total.innerText(), '£8.30');
  assert.match(await legs.nth(0).innerText(), /Off-peak/);
  assert.match(await legs.nth(1).innerText(), /· Peak/);
  await chooseOption(page, 'modal-journey-type', 'One-off Journey');
  assert.equal(await total.innerText(), '£7.40');
  await chooseOption(page, 'modal-journey-type', 'Recurring Routine');
  assert.equal(await total.innerText(), '£8.30');
  if (artifacts) {
    await page.locator('.fare-leg-breakdown').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${artifacts}/barnes-return-preview.png` });
  }
  await page.getByRole('button', { name: 'Add Routine', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal((await savedRule(page)).returnExactFarePeak, 4.6);
  assert.equal((await savedRule(page)).returnExactFareOffPeak, 3.7);
  assert.equal(await page.locator('.planning-period').isVisible(), false);
  assert.ok(await page.locator('.planning-period-desktop').isVisible());
  assert.ok(await page.locator('.planning-period-desktop #plan-start').isVisible());
  assert.equal(await page.locator('#sel-fare-type option').nth(1).textContent(), 'National Railcard / Gold Card');

  for (const viewport of [{ width: 1440, height: 1000 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(viewport);
    const dateTrigger = page.locator(viewport.width < 400 ? '#mobile-plan-start' : '#plan-start');
    if (viewport.width < 400) await page.locator('.planning-period summary').click();
    await dateTrigger.click();
    const calendar = page.getByRole('dialog', { name: /start/i });
    await calendar.getByRole('grid').waitFor();
    const bounds = await calendar.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width);
    await calendar.getByRole('button', { name: 'Next month' }).click();
    await calendar.locator('.period-toggle').click();
    const month = calendar.getByRole('combobox', { name: 'Month' });
    const year = calendar.getByRole('combobox', { name: 'Year' });
    const previousMonth = await month.inputValue();
    const options = await month.locator('option').evaluateAll(options => options.map(option => option.value));
    const otherMonth = options.find(value => value !== previousMonth);
    await month.selectOption(otherMonth);
    assert.equal(await month.inputValue(), otherMonth);
    const previousYear = await year.inputValue();
    const otherYear = await year.locator('option').evaluateAll((options, previous) =>
      options.find(option => option.value !== previous).value, previousYear);
    await year.selectOption(otherYear);
    assert.equal(await year.inputValue(), otherYear);
    await calendar.locator('.calendar-day[tabindex="0"]').press('PageUp');
    assert.equal(await calendar.locator('.calendar-day:focus').count(), 1);
    await page.keyboard.press('Escape');
    await calendar.waitFor({ state: 'hidden' });
    assert.ok(await dateTrigger.evaluate(element => element === document.activeElement));
  }
  await page.setViewportSize({ width: 1440, height: 1000 });

  const comparison = page.locator('.student-comparison-card');
  const compareOptions = comparison.getByRole('button', { name: 'Compare options', exact: true });
  const comparisonRows = comparison.locator('tbody tr');
  await compareOptions.click();
  assert.equal(await comparisonRows.count(), 2);
  const summaryRows = await comparisonRows.allTextContents();
  const summaryLabels = await comparisonRows.locator('td:first-child').allTextContents();
  assert.match(summaryRows[0], /PAYG/);
  const showAllOptions = comparison.getByRole('button', { name: /Show all \d+ options/ });
  const optionCount = Number((await showAllOptions.innerText()).match(/\d+/)[0]);
  await showAllOptions.click();
  assert.equal(await comparisonRows.count(), optionCount);
  assert.deepEqual((await comparisonRows.locator('td:first-child').allTextContents()).slice(0, 2),
    summaryLabels);
  assert.ok(await comparison.getByRole('columnheader', { name: 'Pass price' }).isVisible());
  await comparison.getByRole('button', { name: 'Show fewer options' }).click();
  assert.deepEqual(await comparisonRows.allTextContents(), summaryRows);
  await showAllOptions.click();
  await comparison.getByRole('button', { name: 'Hide comparison' }).click();
  await compareOptions.click();
  assert.deepEqual(await comparisonRows.allTextContents(), summaryRows);
  if (artifacts) await page.screenshot({ path: `${artifacts}/planner-period-desktop-restored.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('.planning-period-desktop').isVisible(), false);
  await page.getByRole('button', { name: '📅 Calendar', exact: true }).click();
  assert.equal(await comparisonRows.count(), 2);
  const comparisonWidth = await comparison.locator('.comparison-table-wrapper').evaluate(element => ({
    visible: element.clientWidth,
    content: element.scrollWidth,
  }));
  assert.ok(comparisonWidth.content <= comparisonWidth.visible + 1, JSON.stringify(comparisonWidth));
  await showAllOptions.click();
  assert.equal(await comparisonRows.count(), optionCount);
  await comparison.getByRole('button', { name: 'Hide comparison' }).click();
  assert.ok(await page.locator('.planning-period').isVisible());
  assert.equal(await page.locator('.day-details-btn').count(), 0);
  const spend = page.locator('.day-spend-details').first();
  const bounds = await spend.evaluate(element => ({
    amountBottom: element.querySelector('.day-spend-value').getBoundingClientRect().bottom,
    barTop: element.querySelector('.mini-cap-bar').getBoundingClientRect().top,
  }));
  assert.ok(bounds.barTop >= bounds.amountBottom - 0.5, JSON.stringify(bounds));
  if (artifacts) await page.screenshot({ path: `${artifacts}/planner-period-mobile.png` });
  if (artifacts) {
    await spend.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${artifacts}/planner-cap-mobile.png` });
  }
  const day = page.locator('.calendar-cell.has-journeys').first();
  const details = page.locator('dialog.day-details-dialog');
  await day.locator('.day-number').tap();
  await details.waitFor();
  assert.ok(await details.getByRole('heading', { name: 'Daily cap details' }).isVisible());
  assert.ok(await details.getByRole('heading', { name: /^Journey summary/ }).isVisible());
  assert.equal(await details.locator('.daily-journey-item').count(), 2);
  const closeDay = details.getByRole('button', { name: 'Close', exact: true });
  assert.ok((await closeDay.boundingBox()).height >= 44);
  assert.ok(await closeDay.evaluate(element => element === document.activeElement));
  if (artifacts) await page.screenshot({ path: `${artifacts}/planner-day-details-mobile.png` });
  await page.keyboard.press('Escape');
  await details.waitFor({ state: 'hidden' });
  assert.ok(await day.evaluate(element => element === document.activeElement));

  await day.press('Space');
  await details.getByRole('button', { name: 'Add journey', exact: true }).tap();
  await page.getByRole('dialog', { name: 'Add travel routine or journey' }).waitFor();
  await page.getByRole('button', { name: 'Close routine setup' }).click();

  await day.press('Enter');
  await details.getByRole('button', { name: /Edit routine for/ }).last().tap();
  await page.getByRole('dialog', { name: 'Edit travel routine' }).waitFor();
  assert.ok(!(await details.isVisible()));
  await page.getByRole('button', { name: 'Close routine setup' }).click();
  for (const name of ['🚇 Journeys', '⚙️ Settings']) {
    await page.getByRole('button', { name, exact: true }).click();
    assert.ok(await page.locator('.planning-period').isVisible());
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('PASS weekday and weekend fares, reverse zones, independent quotes, global period and mobile cap details');

  const asymmetric = await setup(5.2, 4.1);
  await asymmetric.page.locator('.estimated-total-row strong').filter({ hasText: '£9.80' }).waitFor();
  await asymmetric.page.getByRole('button', { name: 'Add Routine', exact: true }).click();
  await asymmetric.page.getByRole('dialog').waitFor({ state: 'hidden' });
  const rule = await savedRule(asymmetric.page);
  assert.equal(rule.exactFarePeak, 4.6);
  assert.equal(rule.returnExactFarePeak, 5.2);
  assert.equal(await asymmetric.page.locator('.day-spend-details').first().innerText(), '£9.80');
  await asymmetric.page.evaluate(() => {
    const key = 'oystersavings_advanced_recurrence_rules';
    const rules = JSON.parse(localStorage.getItem(key));
    for (const rule of rules) {
      delete rule.returnExactFarePeak;
      delete rule.returnExactFareOffPeak;
      delete rule.returnExactBaseFarePeak;
      delete rule.returnExactBaseFareOffPeak;
      delete rule.returnRouteDescription;
    }
    localStorage.setItem(key, JSON.stringify(rules));
  });
  await asymmetric.page.reload();
  await asymmetric.page.waitForFunction(() => JSON.parse(localStorage.getItem('oystersavings_advanced_recurrence_rules'))[0]?.returnExactFarePeak === 5.2);
  await asymmetric.page.locator('.day-spend-details').first().waitFor();
  assert.equal(await asymmetric.page.locator('.day-spend-details').first().innerText(), '£9.80');
  assert.deepEqual(asymmetric.errors, []);
  console.log('PASS asymmetric return quote survives saving/forecast and legacy routines acquire independent reverse fares on reload');

  const corrected = await setup(4.6, 3.7, true);
  const correctedPage = corrected.page;
  const correction = correctedPage.locator('.modal-station-correction');
  await correction.getByText('Originally selected Waterloo.').waitFor();
  assert.match(await correctedPage.locator('.fare-leg-breakdown').innerText(), /London Waterloo/);
  const explanation = correction.getByRole('button', { name: 'Why was the station changed?' });
  await explanation.scrollIntoViewIfNeeded();
  const originalHeight = (await correction.boundingBox()).height;
  await explanation.press('Enter');
  const bubble = correction.getByText('TfL quoted a lower fare using another entry for the same station.');
  await bubble.waitFor();
  assert.equal((await correction.boundingBox()).height, originalHeight);
  if (artifacts) {
    await correctedPage.screenshot({ path: `${artifacts}/planner-station-correction.png` });
  }
  await explanation.press('Escape');
  await bubble.waitFor({ state: 'hidden' });
  assert.ok(await correctedPage.getByRole('dialog').isVisible());
  await correction.getByRole('button', { name: 'Use original' }).click();
  await correctedPage.getByText('Outbound rates: peak £6.60 · off-peak £5.40').waitFor();
  await correction.getByRole('button', { name: 'Undo' }).click();
  await correctedPage.getByText('Outbound rates: peak £4.60 · off-peak £3.70').waitFor();
  for (const day of ['Mon', 'Fri']) {
    await correctedPage.locator('.day-selector').getByRole('button', { name: day, exact: true }).click();
  }
  await correctedPage.getByRole('button', { name: 'Add Routine', exact: true }).click();
  await correctedPage.getByRole('dialog').waitFor({ state: 'hidden' });
  const correctedRule = await savedRule(correctedPage);
  assert.equal(correctedRule.destinationStation, '910GWATRLMN');
  assert.equal(correctedRule.originalDestinationStation, '940GZZLUWLO');
  assert.equal(correctedRule.fareCorrectionReason, 'cheaper');
  assert.equal(correctedRule.exactFarePeak, 4.6);
  assert.equal(correctedRule.returnExactFarePeak, 4.6);
  await correctedPage.getByText('Outbound TfL fare · £4.60 peak · £3.70 off-peak').waitFor();
  assert.equal(await correctedPage.locator('.day-spend-value').first().innerText(), '£9.20');
  const card = correctedPage.locator('.rule-card').filter({ hasText: 'Outbound TfL fare' });
  for (const width of [1440, 390, 320]) {
    await correctedPage.setViewportSize({ width, height: 844 });
    if (width === 390) {
      await correctedPage.getByRole('button', { name: '🚇 Journeys', exact: true }).click();
    }
    await card.waitFor();
    assert.match(await card.locator('.rule-detail').innerText(), /Tu,We,Th/);
    const layout = await card.evaluate(element => {
      const details = element.querySelector('.rule-detail').getBoundingClientRect();
      const actions = element.querySelector('.rule-actions').getBoundingClientRect();
      const fare = element.querySelector('.saved-corrected-fare').getBoundingClientRect();
      return {
        detailsWidth: details.width,
        cardWidth: element.clientWidth,
        fareTop: fare.top,
        actionsBottom: actions.bottom,
        overflow: element.scrollWidth - element.clientWidth,
      };
    });
    assert.ok(layout.detailsWidth > layout.cardWidth / 2, JSON.stringify({ width, ...layout }));
    assert.ok(layout.fareTop >= layout.actionsBottom && layout.overflow <= 1, JSON.stringify({ width, ...layout }));
  }
  await correctedPage.setViewportSize({ width: 1440, height: 1000 });

  const oneOff = await setup(4.6, 3.7, true, { oneOff: true });
  const oneOffCorrection = oneOff.page.locator('.modal-station-correction');
  await oneOffCorrection.getByText('Originally selected Waterloo.').waitFor();
  await oneOffCorrection.getByRole('button', { name: 'Use original' }).click();
  await oneOff.page.getByText('Outbound rates: peak £6.60 · off-peak £5.40').waitFor();
  await oneOffCorrection.getByRole('button', { name: 'Undo' }).click();
  await oneOff.page.getByText('Outbound rates: peak £4.60 · off-peak £3.70').waitFor();
  await enterJourneyDate(oneOff.page, '19/10/2026');
  await oneOff.page.getByRole('button', { name: 'Add Journey', exact: true }).click();
  await oneOff.page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal((await savedRule(oneOff.page)).destinationStation, '910GWATRLMN');
  await oneOff.page.getByText('TfL fare · £9.20 before caps', { exact: true }).waitFor();
  assert.equal(await oneOff.page.locator('.day-spend-value').first().innerText(), '£9.20');

  await oneOff.page.evaluate(() => {
    const key = 'oystersavings_advanced_recurrence_rules';
    const rules = JSON.parse(localStorage.getItem(key));
    rules[0].destinationStation = '940GZZLUWLO';
    rules[0].destinationStationName = 'Waterloo';
    rules[0].exactFarePeak = 6.6;
    rules[0].returnExactFarePeak = 6.6;
    delete rules[0].originalOriginStation;
    delete rules[0].originalDestinationStation;
    delete rules[0].fareCorrectionReason;
    localStorage.setItem(key, JSON.stringify(rules));
  });
  await oneOff.page.reload();
  await oneOff.page.getByText('TfL fare · £9.20 before caps', { exact: true }).waitFor();
  assert.equal((await savedRule(oneOff.page)).destinationStation, '910GWATRLMN');

  await oneOff.page.evaluate(() => localStorage.removeItem('oystersavings_station_fare_cache'));
  await oneOff.page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
  await oneOff.page.reload();
  await oneOff.page.getByText('TfL fare · £9.20 before caps', { exact: true }).waitFor();
  assert.equal((await savedRule(oneOff.page)).returnExactFarePeak, 4.6);
  assert.deepEqual(oneOff.errors, []);

  const estimatedRailcard = await setup(4.6, 3.7, true, { oneOff: true, staleRailcardQuote: true });
  await enterJourneyDate(estimatedRailcard.page, '03/12/2026');
  await estimatedRailcard.page.locator('.modal-station-correction').getByText('Originally selected Waterloo.').waitFor();
  await estimatedRailcard.page.getByText('Outbound rates: peak £4.60 · off-peak £2.45').waitFor();
  assert.match(await estimatedRailcard.page.locator('.fare-leg-breakdown').innerText(), /Barnes → London Waterloo[\s\S]*£4\.60/);
  assert.ok(estimatedRailcard.railcardRequests.has('/StopPoint/910GBARNES/FareTo/940GZZLUWLO'));
  assert.ok(estimatedRailcard.railcardRequests.has('/StopPoint/910GBARNES/FareTo/910GWATRLMN'));
  await estimatedRailcard.page.getByRole('button', { name: 'Add Journey', exact: true }).click();
  await estimatedRailcard.page.getByRole('dialog').waitFor({ state: 'hidden' });
  const refreshedRailcardRule = await savedRule(estimatedRailcard.page);
  assert.equal(refreshedRailcardRule.destinationStation, '910GWATRLMN');
  assert.equal(refreshedRailcardRule.exactFarePeak, 4.6);
  assert.equal(refreshedRailcardRule.exactFareOffPeak, 2.45);
  assert.deepEqual(estimatedRailcard.errors, []);
  console.log('PASS cached Railcard estimate is refreshed and the corrected fare is saved');

  const reverseMoreExpensive = await setup(7, 6, true);
  assert.equal(await reverseMoreExpensive.page.getByRole('button', { name: 'Use original' }).count(), 0);
  assert.equal(await reverseMoreExpensive.page.locator('.estimated-total-row strong').innerText(), '£13.20');

  await correctedPage.goto(baseUrl, { waitUntil: 'networkidle' });
  await correctedPage.setViewportSize({ width: 390, height: 844 });
  await correctedPage.getByText('Check a single fare', { exact: true }).click();
  const from = correctedPage.getByRole('combobox', { name: 'From' });
  const to = correctedPage.getByRole('combobox', { name: 'To' });
  await from.fill('Barnes');
  await correctedPage.getByRole('option').filter({ hasText: /^Barnes\s/ }).first().click();
  await to.fill('Waterloo');
  await correctedPage.getByRole('option').filter({ hasText: /^Waterloo\s/ }).first().click();
  await correctedPage.getByRole('button', { name: 'Check fare', exact: true }).click();
  await correctedPage.getByText('Originally selected Waterloo.').waitFor();
  assert.equal(await to.inputValue(), 'London Waterloo');
  assert.ok(await correctedPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const restoreOriginal = correctedPage.getByRole('button', { name: 'Use original' });
  const tflFareFinder = correctedPage.getByRole('link', { name: 'Open TfL fare finder' });
  for (const action of [restoreOriginal, tflFareFinder]) {
    assert.equal(await action.evaluate(element => getComputedStyle(element).textDecorationLine), 'none');
  }
  assert.match(await tflFareFinder.getAttribute('href'), /^https:\/\/tfl\.gov\.uk\/.*\/single-fare-finder$/);
  if (artifacts) {
    await tflFareFinder.scrollIntoViewIfNeeded();
    await correctedPage.screenshot({ path: `${artifacts}/single-fare-station-correction-mobile.png` });
  }
  await restoreOriginal.click();
  await correctedPage.getByText('£6.60', { exact: true }).waitFor();
  assert.equal(await to.inputValue(), 'Waterloo');
  await correctedPage.getByRole('button', { name: 'Undo', exact: true }).click();
  await correctedPage.locator('.fare-result').getByText('£4.60', { exact: true }).waitFor();
  assert.equal(await to.inputValue(), 'London Waterloo');
  await to.fill('Waterloo');
  await correctedPage.getByRole('option').filter({ hasText: /^Waterloo\s/ }).first().click();
  await from.fill('London Waterloo');
  await correctedPage.getByRole('option').filter({ hasText: /^London Waterloo\s/ }).first().click();
  await correctedPage.getByRole('button', { name: 'Check fare', exact: true }).click();
  await correctedPage.getByText('Choose two different stations for this journey.').waitFor();
  await correctedPage.route('https://api.tfl.gov.uk/StopPoint/940GZZDLGRE/FareTo/910GBARNES?**', route =>
    route.fulfill({ status: 404, json: {} }),
  );
  await from.fill('Greenwich DLR');
  await correctedPage.getByRole('option').filter({ hasText: /^Greenwich DLR Station\s/i }).first().click();
  await to.fill('Barnes');
  await correctedPage.getByRole('option').filter({ hasText: /^Barnes\s/ }).first().click();
  await correctedPage.getByRole('button', { name: 'Check fare', exact: true }).click();
  await correctedPage.getByText(/Originally selected Greenwich DLR Station/i).waitFor();
  assert.match(await from.inputValue(), /^Greenwich Rail Station$/i);
  await correctedPage.getByRole('button', { name: 'Why was the station changed?' }).click();
  const mobileBubble = correctedPage.getByText('TfL found a fare using another entry for the same station. The original selection was missing a fare.');
  await mobileBubble.waitFor();
  const bubbleBounds = await mobileBubble.boundingBox();
  assert.ok(bubbleBounds.x >= 0 && bubbleBounds.x + bubbleBounds.width <= 390);
  if (artifacts) await correctedPage.screenshot({ path: `${artifacts}/single-fare-correction-popover-mobile.png` });
  assert.deepEqual(corrected.errors, []);
  console.log('PASS station correction, original selection, same-station validation and return quote protection');
} finally {
  await browser.close();
}

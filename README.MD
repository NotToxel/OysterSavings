# OysterSavings

OysterSavings helps London travellers compare pay as you go, caps, Railcard discounts and Travelcards against their journeys. Your travel-history CSV is analysed privately in your browser.

![OysterSavings homepage](static/images/readme/oystersavings_landing.png)

## Start with your journeys

1. Select **Import journey history** on Overview to upload a TfL Oyster or contactless CSV. Use **Need your CSV? Export guide** for the six-step TfL export walkthrough.
2. Or select **Try sample analysis** and choose a demo commuter profile to explore without a file.
3. Review your ticket recommendation, then explore journey patterns, eligible discounts, cap usage and individual transactions in Analysis.
4. Compare ticket products or plan future routines in the Planner. Select only discounts you qualify for; the app does not verify eligibility.

All dashboard screenshots below use the app's built-in sample journeys. Fare comparisons are estimates based on modelled fares and your travel pattern, not a personal TfL fare quote.

<details>
<summary>CSV import, export guide and demo profiles</summary>

![Local TfL CSV import panel](static/images/readme/history_upload.png)
![Guided TfL history export walkthrough](static/images/readme/walkthrough_active.png)
![Built-in sample commuter profiles](static/images/readme/demo_profiles.png)

</details>

## Understand your travel

Once journeys are loaded, Overview shows journey count, total spend, excluded rows and cap-hit days, with links to each tool. Multiple cards can be analysed together or individually.

![Overview dashboard with loaded sample history](static/images/readme/dashboard_overview.png)

### Analysis

The recommendation summarises the best-fitting ticket for the selected discount scenario and exposes its assumptions. Four views help explain the result:

- **Insights**: travel patterns, commuter personas and time-of-day activity.
- **Discounted Fares**: historical comparisons with eligible concessions and Railcards, including configurable card costs.
- **Cap Analysis**: daily and weekly cap usage.
- **Journeys**: searchable transactions with mode, peak/off-peak and cap filters.

![Insights dashboard](static/images/readme/analysis_insights.png)

<details>
<summary>Discounted fares, cap analysis and journey log</summary>

![Analysis recommendation and navigation](static/images/readme/analysis_tab.png)
![Discounted fares](static/images/readme/analysis_savings.png)
![Cap analysis](static/images/readme/analysis_caps.png)
![Journeys table](static/images/readme/analysis_journeys.png)

</details>

<details>
<summary>Multiple cards in one analysis</summary>

Alex's built-in demo includes an Oyster card and a contactless card. Switch between individual cards and **Combined** to compare their travel together.

![Combined analysis of Alex's Oyster and contactless cards](static/images/readme/analysis_multiple_cards.png)

</details>

## Compare ticket products

Compare PAYG, Railcard and concession scenarios, Travelcards and Bus & Tram Passes over **1 Week**, **1 Month** or **1 Year**. The recommendation follows your eligible-discount setting; toggling products in the chart changes visibility without changing the recommendation. The cost table breaks the comparison down by zone.

![Weekly product comparison and recommendation](static/images/readme/compare_tab.png)

<details>
<summary>Monthly comparison chart and cost table</summary>

![Full monthly product comparison](static/images/readme/compare_monthly.png)

</details>

## Plan future journeys

Use **Set up my commute** to create a return routine, or import detected routines from your history. Add one-off journeys from the calendar, choose outbound and return times, and adjust the planning period. Forecasts apply caps and compare PAYG with pass options. Station-based mode queries official TfL fares, including separate outbound and return lookups; simple mode uses zone-based estimates.

![Commuter routine planner](static/images/readme/planner_tab.png)

<details>
<summary>Journey setup and populated calendar</summary>

![Adding a one-off bus journey](static/images/readme/planner_journey_setup.png)
![Calendar with routine and one-off journey costs](static/images/readme/planner_calendar.png)

</details>

## Privacy

- CSV parsing and fare-product comparisons run locally in the browser. Raw travel history is not uploaded to an OysterSavings server.
- The app has no analytics trackers or third-party scripts. Station fare lookups go directly to the official TfL API.
- Parsed travel history is held in browser memory for the session; reloading or starting a new upload clears it.
- Fare preferences, planner routines, an optional default home station and cached TfL fare responses can persist in this browser's local storage. Clear this site's browser data to remove saved settings and caches.

## Refresh screenshots

Run `npm run screenshots` to regenerate the desktop images in [`static/images/readme/`](static/images/readme/).

The script uses built-in sample journeys and omits the demo-mode banner from captures. It includes the homepage, CSV import and export guide, demo profiles, all four analysis tabs, combined cards, overview, weekly/monthly comparisons and planner views. The image set is replaced only after every capture succeeds.

## Built with

Svelte 5, SvelteKit, TypeScript, Vite, Tailwind CSS, PapaParse and Chart.js. All app scripts and assets are bundled locally.

## License

OysterSavings is licensed under [AGPL-3.0](LICENSE).

The bundled Inter font is licensed under the [SIL Open Font License 1.1](static/fonts/OFL-Inter.txt).

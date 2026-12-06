<script lang="ts">
  import SelectField from '$lib/components/SelectField.svelte';
  import FareStationInput from './FareStationInput.svelte';
  import FareStationCorrection from './FareStationCorrection.svelte';
  import type { StationSearchResult } from '$lib/data/stationService';
  import { BUS_DAILY_CAP, BUS_SINGLE_FARE, HOPPER_WINDOW_MINUTES } from '$lib/data/fareRates';
  import { lookupQuickFare } from '$lib/engine/tflApi';
  import { QUICK_FARE_PASSENGERS, quickFareQuote, type QuickFare, type QuickFarePassenger, type QuickFareTicket } from '$lib/engine/quickFare';
  import { resolveFareStations, sameFareStation, type FareCorrectionReason, type FareStations } from '$lib/engine/fareStations';

  const id = $props.id();
  let mode = $state<'rail' | 'bus'>('rail');
  let passenger = $state<QuickFarePassenger>('Adult');
  let origin = $state<StationSearchResult | null>(null);
  let destination = $state<StationSearchResult | null>(null);
  let fare = $state<QuickFare | null>(null);
  let corrected = $state<FareStations | null>(null);
  let suggestion = $state<{ stations: FareStations; reason?: FareCorrectionReason; fare: QuickFare } | null>(null);
  let useOriginal = $state(false);
  let message = $state('');
  let noFare = $state(false);
  let loading = $state(false);
  let slowLookup = $state(false);

  $effect(() => {
    slowLookup = false;
    if (!loading) return;
    const timer = window.setTimeout(() => { slowLookup = true; }, 2500);
    return () => window.clearTimeout(timer);
  });
  let requestId = 0;
  const currency = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
  const tflFinder = 'https://tfl.gov.uk/fares/find-fares/tube-and-rail-fares/single-fare-finder';
  let passengerLabel = $derived(QUICK_FARE_PASSENGERS.find(option => option.id === passenger)?.label);
  let displayedOrigin = $derived(corrected ? { ...corrected.from, matchScore: 0 } : origin);
  let displayedDestination = $derived(corrected ? { ...corrected.to, matchScore: 0 } : destination);
  let stationRequiresContactless = $derived(Boolean(displayedOrigin?.info.contactlessOnly || displayedDestination?.info.contactlessOnly));

  function clearResult(resetSuggestion = true) {
    requestId += 1;
    fare = null;
    corrected = null;
    if (resetSuggestion) {
      suggestion = null;
      useOriginal = false;
    }
    message = '';
    noFare = false;
    loading = false;
  }

  function swapStations() {
    [origin, destination] = [destination, origin];
    clearResult();
  }

  function restoreStations() {
    useOriginal = true;
    void checkFare();
  }

  function undoRestoreStations() {
    if (!suggestion) return;
    clearResult(false);
    useOriginal = false;
    corrected = suggestion.stations;
    fare = suggestion.fare;
  }

  function changeMode(next: typeof mode) {
    if (mode === next) return;
    mode = next;
    clearResult();
  }

  async function checkFare(event?: SubmitEvent) {
    event?.preventDefault();
    if (loading) return;
    clearResult(false);
    const from = origin;
    const to = destination;
    if (!from?.info.naptanId || !to?.info.naptanId) {
      message = 'Choose a station from each list.';
      return;
    }
    if (sameFareStation(from, to)) {
      message = 'Choose two different stations for this journey.';
      return;
    }

    const id = requestId;
    loading = true;
    try {
      const original = { from, to };
      const selectedPassenger = passenger;
      const { result, stations, reason } = await resolveFareStations(
        original,
        ({ from, to }) => lookupQuickFare(from.info.naptanId!, to.info.naptanId!, selectedPassenger),
        (quote, { from, to }) => ['isError' in quote
          ? quote.reason === 'no_route' ? 'no_route' : null
          : quickFareQuote(quote, Boolean(from.info.contactlessOnly || to.info.contactlessOnly), selectedPassenger)],
        useOriginal,
      );
      if (id !== requestId) return;
      if ('isError' in result) {
        switch (result.reason) {
          case 'no_route':
            noFare = true;
            message = passenger === 'Adult'
              ? 'TfL returned no fare for these stations.'
              : 'TfL returned no fare for this passenger.';
            break;
          case 'offline':
            message = 'You’re offline. Reconnect, then check the fare again.';
            break;
          default:
            message = 'TfL fares are temporarily unavailable. Try checking again.';
        }
      } else {
        fare = result;
        corrected = stations === original ? null : stations;
        if (corrected) suggestion = { stations, reason, fare: result };
        else if (!useOriginal) suggestion = null;
      }
    } catch {
      if (id === requestId) message = 'Could not get a fare from TfL. Try again in a moment.';
    } finally {
      if (id === requestId) loading = false;
    }
  }

  function checkAdultFare() {
    passenger = 'Adult';
    clearResult();
    void checkFare();
  }
</script>

{#snippet tflFareLink()}
  <a class="tfl-fare-link" href={tflFinder} target="_blank" rel="noopener noreferrer">
    Open TfL fare finder
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 12 12 4m-5 0h5v5" />
    </svg>
  </a>
{/snippet}

{#snippet ticketPrices(tickets: QuickFareTicket[])}
  <dl class="ticket-list">
    {#each tickets as ticket}
      <div class="ticket">
        <dt>{ticket.label}</dt>
        <dd class="amount">{currency.format(ticket.amount)}</dd>
        {#if ticket.timing}<dd class="timing">{ticket.timing}</dd>{/if}
        {#each ticket.notes as note}<dd class="timing">{note}</dd>{/each}
      </div>
    {/each}
  </dl>
{/snippet}

<details
  class="fare-finder"
  ontoggle={({ currentTarget }) => {
    if (currentTarget.open && currentTarget.getBoundingClientRect().bottom > window.innerHeight) {
      currentTarget.scrollIntoView({ block: 'start' });
    }
  }}
>
  <summary>
    Check a single fare
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
      <path d="m5 7.5 5 5 5-5" />
    </svg>
  </summary>
  <div class="finder-panel">
    <div class="fare-modes" role="group" aria-label="Travel mode">
      <button type="button" aria-pressed={mode === 'rail'} onclick={() => changeMode('rail')}>Tube &amp; rail</button>
      <button type="button" aria-pressed={mode === 'bus'} onclick={() => changeMode('bus')}>Bus &amp; tram</button>
    </div>
    {#if mode === 'rail'}
      <form onsubmit={checkFare}>
        <div class="stations">
          <FareStationInput label="From" bind:station={() => displayedOrigin, (station) => { origin = station; clearResult(); }} />
          <button class="swap tooltip" type="button" aria-label="Swap stations" data-tooltip="Swap stations" disabled={!origin || !destination} onclick={swapStations}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" />
            </svg>
          </button>
          <FareStationInput label="To" bind:station={() => displayedDestination, (station) => { destination = station; clearResult(); }} />
        </div>
        {#if suggestion && origin && destination && (corrected || useOriginal)}
          <FareStationCorrection original={{ from: origin, to: destination }} corrected={suggestion.stations} reason={suggestion.reason} restore={restoreStations} undo={undoRestoreStations} usingOriginal={useOriginal} />
        {/if}
        <div class="fare-controls">
          <div class="passenger-field">
            <label for={`${id}-passenger`}>Passenger</label>
            <SelectField id={`${id}-passenger`} bind:value={passenger} onchange={() => clearResult()}
              options={QUICK_FARE_PASSENGERS.map(({ id, label }) => ({ value: id, label }))}
            />
          </div>
          <button class="btn-primary" type="submit" disabled={loading}>{loading ? 'Checking…' : 'Check fare'}</button>
        </div>
      </form>
    {/if}
    <div class="fare-result" aria-live="polite" aria-atomic="true">
      {#if mode === 'bus'}
        {@render ticketPrices([
          { label: 'Adult single / Hopper', amount: BUS_SINGLE_FARE, timing: '', notes: [] },
          { label: 'Adult bus & tram daily cap', amount: BUS_DAILY_CAP, timing: '', notes: [] },
        ])}
        <p>Use the same card or device for every touch-in. Further bus and tram rides within {HOPPER_WINDOW_MINUTES} minutes of your first touch-in are included in the Hopper fare.</p>
        <p><a href="https://tfl.gov.uk/how-to-pay/check-travel-costs/bus-and-tram-fares">Bus and tram discounts, caps and passes</a></p>
      {:else if loading}
        <p>{slowLookup ? 'Still waiting for TfL fares…' : 'Checking fares with TfL…'}</p>
        <div class="fare-skeleton" aria-hidden="true">
          <span></span><span></span>
          <span></span><span></span>
        </div>
      {:else if message}
        <p>{message}</p>
        {#if noFare}
          <div class="result-actions">
            {#if passenger !== 'Adult'}
              <button class="text-action" type="button" onclick={checkAdultFare}>Check adult fare</button>
            {/if}
            {@render tflFareLink()}
          </div>
        {/if}
      {:else if fare}
        <div class="result-heading">
          <h3>{displayedOrigin?.info.name} <span aria-hidden="true">→</span><span class="sr-only"> to </span> {displayedDestination?.info.name}</h3>
          <p>{passengerLabel} · One way</p>
        </div>
        {#each fare.routes as route}
          {@const contactlessOnly = route.contactlessOnly ?? stationRequiresContactless}
          {@const showPayAsYouGo = route.payAsYouGo.length > 0 && (!contactlessOnly || passenger === 'Adult')}
          <section class="route-fare">
            <h4>{route.title}</h4>
            {#if route.description}<p>{route.description}</p>{/if}
            {#if route.payAsYouGo.length}
              {#if contactlessOnly}
                <p class="payment-note">
                  Contactless only.
                  {#if passenger !== 'Adult'}<button class="text-action" type="button" onclick={checkAdultFare}>Check adult fare</button>{/if}
                </p>
              {:else}
                <p class="payment-note">{passenger === 'Adult' ? 'Pay as you go · Oyster or contactless' : 'Pay as you go · Eligible Oyster card or photocard'}</p>
              {/if}
            {/if}
            {#if showPayAsYouGo}
              {@render ticketPrices(route.payAsYouGo)}
            {/if}
            {#each route.notes as note}<p>{note}</p>{/each}
            {#if route.otherTickets.length}
              {#if showPayAsYouGo}
                <details class="fare-details">
                  <summary class="app-disclosure">Other tickets</summary>
                  {@render ticketPrices(route.otherTickets)}
                </details>
              {:else}
                {@render ticketPrices(route.otherTickets)}
              {/if}
            {/if}
          </section>
        {/each}
        <div class="result-actions">
          {@render tflFareLink()}
        </div>
      {/if}
    </div>
  </div>
</details>

<style>
  .fare-finder {
    width: min(100%, 660px);
    margin: 1rem auto 0;
    scroll-margin-top: var(--home-scroll-offset, 6rem);
    text-align: center;
  }

  .fare-finder > summary {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 44px;
    padding: 0.45rem 0.75rem;
    color: var(--color-oyster-blue-light);
    font-size: 0.9rem;
    font-weight: 700;
    cursor: pointer;
    list-style: none;
  }

  summary:hover { color: var(--color-text-primary); }
  .fare-finder > summary::-webkit-details-marker { display: none; }
  .fare-finder > summary svg { width: 16px; height: 16px; }
  .fare-finder[open] > summary svg { transform: rotate(180deg); }

  .finder-panel {
    position: relative;
    z-index: 2;
    padding: clamp(0.9rem, 3vw, 1.25rem);
    border: 1px solid var(--color-border);
    border-radius: 14px;
    background: var(--color-bg-card);
    text-align: left;
  }

  .fare-result p {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 0.85rem;
    line-height: 1.5;
  }

  .fare-modes {
    display: flex;
    gap: 1rem;
    border-bottom: 1px solid var(--color-border);
  }

  .fare-modes button {
    min-height: 44px;
    padding: 0 0.25rem;
    border-bottom: 2px solid transparent;
    color: var(--color-text-secondary);
    font-size: 0.9rem;
    font-weight: 700;
  }

  .fare-modes button[aria-pressed="true"] {
    border-bottom-color: var(--color-oyster-blue-light);
    color: var(--color-text-primary);
  }

  form { display: grid; gap: 0.85rem; margin-top: 0.85rem; }

  .stations,
  .fare-controls {
    display: grid;
    gap: 0.65rem;
    align-items: end;
  }

  .stations { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); }
  .fare-controls { grid-template-columns: minmax(0, 1fr) auto; }
  .passenger-field { display: grid; gap: 0.4rem; }
  .passenger-field label { color: var(--color-text-secondary); font-size: 0.8rem; font-weight: 650; }
  form .btn-primary { min-height: 44px; justify-content: center; }
  .swap {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    color: var(--color-oyster-blue-light);
  }

  .swap:hover:not(:disabled) { background: var(--color-bg-glass-hover); }
  .swap:disabled { opacity: 0.45; }
  .swap svg { width: 20px; height: 20px; }
  .fare-result:not(:empty) { display: grid; gap: 0.75rem; margin-top: 1rem; }
  .result-heading h3 { margin: 0 0 0.2rem; font-size: 1.05rem; overflow-wrap: anywhere; }
  .route-fare { display: grid; gap: 0.5rem; padding-top: 0.75rem; border-top: 1px solid var(--color-border); }
  .route-fare h4 { margin: 0; font-size: 0.95rem; }
  .route-fare .payment-note { color: var(--color-oyster-blue-light); }
  .fare-skeleton {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.75rem;
    animation: reveal-fare-skeleton 0s 160ms both;
  }
  .fare-skeleton span {
    height: 1rem;
    width: min(100%, 9rem);
    border-radius: 4px;
    background: var(--color-bg-glass-hover);
  }
  .fare-skeleton span:nth-child(even) { width: 3rem; }
  @keyframes reveal-fare-skeleton { from { visibility: hidden; } to { visibility: visible; } }

  .ticket-list { display: grid; gap: 0.45rem; margin: 0; }
  .ticket { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.15rem 0.75rem; align-items: baseline; }
  dt { color: var(--color-text-primary); font-size: 0.9rem; font-weight: 650; }
  dd { margin: 0; }
  .amount { color: var(--color-text-primary); font-size: 1.2rem; font-weight: 750; font-variant-numeric: tabular-nums; }
  .timing { grid-column: 1 / -1; color: var(--color-text-secondary); font-size: 0.85rem; line-height: 1.5; }
  .fare-details summary { padding: 0.55rem 0; color: var(--color-oyster-blue-light); cursor: pointer; font-size: 0.85rem; }
  .text-action { color: var(--color-oyster-blue-light); text-decoration: underline; text-underline-offset: 0.16em; }
  .text-action { min-height: 32px; margin-right: 0.65rem; }
  .result-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    font-size: 0.85rem;
  }
  .tfl-fare-link {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 44px;
    padding: 0.45rem 0.75rem;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    color: var(--color-text-primary);
    font-weight: 600;
    text-decoration: none;
  }
  .tfl-fare-link:hover {
    border-color: var(--color-border-accent);
    background: var(--color-bg-glass-hover);
  }
  .tfl-fare-link svg { width: 14px; height: 14px; color: var(--color-text-secondary); }

  @media (max-width: 1100px) {
    .fare-finder { scroll-margin-top: var(--home-scroll-offset, 9.75rem); }
  }

  @media (max-width: 560px) {
    .stations { grid-template-columns: minmax(0, 1fr) 44px; }
    .stations > :global(.station-field) { grid-column: 1; }
    .swap { grid-column: 2; grid-row: 1 / 3; align-self: center; }
    .swap svg { transform: rotate(90deg); }
    .fare-controls { grid-template-columns: minmax(0, 1fr); }
  }
</style>

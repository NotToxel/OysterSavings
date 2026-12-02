<script lang="ts">
  import FareStationInput from './FareStationInput.svelte';
  import type { StationSearchResult } from '$lib/data/stationService';
  import { lookupLiveStationFare, type StationFare } from '$lib/engine/tflApi';

  let origin = $state<StationSearchResult | null>(null);
  let destination = $state<StationSearchResult | null>(null);
  let fare = $state<StationFare | null>(null);
  let message = $state('');
  let loading = $state(false);
  let requestId = 0;
  const currency = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
  let options = $derived(fare ? (fare.options?.length ? fare.options : [fare]) : []);

  function clearResult() {
    requestId += 1;
    fare = null;
    message = '';
    loading = false;
  }

  async function checkFare(event: SubmitEvent) {
    event.preventDefault();
    clearResult();
    const from = origin?.info.naptanId;
    const to = destination?.info.naptanId;
    if (!from || !to) {
      message = 'Choose a station from each list.';
      return;
    }
    if (from === to) {
      message = 'Choose two different stations.';
      return;
    }

    const id = requestId;
    loading = true;
    try {
      const result = await lookupLiveStationFare(from, to);
      if (id !== requestId) return;
      if ('isError' in result) {
        message = result.reason === 'no_route'
          ? 'TfL has no pay as you go fare for this journey.'
          : 'Could not get a fare from TfL. Try again in a moment.';
      } else {
        fare = result;
      }
    } catch {
      if (id === requestId) message = 'Could not get a fare from TfL. Try again in a moment.';
    } finally {
      if (id === requestId) loading = false;
    }
  }
</script>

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
    <p class="fare-description">Adult pay as you go fares from TfL for one journey.</p>
    <form onsubmit={checkFare}>
      <FareStationInput label="From" bind:station={() => origin, (station) => { origin = station; clearResult(); }} />
      <FareStationInput label="To" bind:station={() => destination, (station) => { destination = station; clearResult(); }} />
      <button class="btn-primary" type="submit" disabled={loading}>Check fare</button>
    </form>
    <div class="fare-result" aria-live="polite" aria-atomic="true">
      {#if loading}
        <p>Checking fares with TfL…</p>
      {:else if message}
        <p>{message}</p>
      {:else if fare}
        <p>{origin?.info.name} → {destination?.info.name}</p>
        {#each options as option}
          <div class="route-fare">
            {#if options.length > 1 || (option.routeDescription && option.routeDescription !== 'Default Route')}
              <p>{option.routeDescription || 'Default route'}</p>
            {/if}
            <dl>
              <div><dt>Peak</dt><dd>{currency.format(option.peak)}</dd></div>
              <div><dt>Off-peak</dt><dd>{currency.format(option.offPeak)}</dd></div>
            </dl>
          </div>
        {/each}
        {#if origin?.info.contactlessOnly || destination?.info.contactlessOnly}
          <p>This journey requires contactless payment.</p>
        {/if}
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

  summary {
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
  summary::-webkit-details-marker { display: none; }
  summary svg { width: 16px; height: 16px; }
  details[open] summary svg { transform: rotate(180deg); }

  .finder-panel {
    position: relative;
    z-index: 2;
    padding: clamp(0.9rem, 3vw, 1.25rem);
    border: 1px solid var(--color-border);
    border-radius: 14px;
    background: var(--color-bg-card);
    text-align: left;
  }

  .fare-description,
  .fare-result p {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 0.85rem;
    line-height: 1.5;
  }

  form {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
    gap: 0.85rem;
    align-items: end;
    margin-top: 0.85rem;
  }

  form button { min-height: 44px; justify-content: center; }
  .fare-result:not(:empty) { display: grid; gap: 0.75rem; margin-top: 1rem; }
  .route-fare { display: grid; gap: 0.4rem; padding-top: 0.7rem; border-top: 1px solid var(--color-border); }
  dl { display: flex; flex-wrap: wrap; gap: 0.65rem 2.25rem; margin: 0; }
  dt { color: var(--color-text-secondary); font-size: 0.75rem; }
  dd { margin: 0; color: var(--color-text-primary); font-size: 1.35rem; font-weight: 750; font-variant-numeric: tabular-nums; }

  @media (max-width: 1100px) {
    .fare-finder { scroll-margin-top: var(--home-scroll-offset, 9.75rem); }
  }

  @media (max-width: 560px) {
    form { grid-template-columns: minmax(0, 1fr); }
  }
</style>

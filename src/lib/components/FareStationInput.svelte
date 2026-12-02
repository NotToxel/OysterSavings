<script lang="ts">
  import { formatZoneDisplay, searchStations, type StationSearchResult } from '$lib/data/stationService';
  import StationModeIcons from './StationModeIcons.svelte';

  let { label, station = $bindable(null) }: {
    label: string;
    station?: StationSearchResult | null;
  } = $props();

  const id = $props.id();
  let query = $state('');
  let focused = $state(false);
  let activeIndex = $state(-1);
  let searching = $derived(focused && !station && query.trim().length >= 2);
  let matches = $derived(searching
    ? searchStations(query, 12).filter(({ info }) => info.naptanId).slice(0, 6)
    : []);

  function choose(match: StationSearchResult) {
    station = match;
    query = '';
    activeIndex = -1;
  }

  function handleKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && searching) {
      event.preventDefault();
      focused = false;
      activeIndex = -1;
    } else if (matches.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      activeIndex = activeIndex < 0 && step < 0
        ? matches.length - 1
        : (activeIndex + step + matches.length) % matches.length;
    } else if (event.key === 'Enter' && matches[activeIndex]) {
      event.preventDefault();
      choose(matches[activeIndex]);
    }
  }
</script>

<div class="station-field">
  <label for={id}>{label}</label>
  <input
    {id}
    class="input-field"
    type="text"
    role="combobox"
    aria-autocomplete="list"
    aria-expanded={matches.length > 0}
    aria-controls={matches.length ? `${id}-results` : undefined}
    aria-activedescendant={matches[activeIndex] ? `${id}-option-${activeIndex}` : undefined}
    autocomplete="off"
    spellcheck="false"
    placeholder="Search stations"
    required
    value={station?.info.name ?? query}
    oninput={(event) => {
      query = event.currentTarget.value;
      station = null;
      focused = true;
      activeIndex = -1;
    }}
    onfocus={() => { focused = true; }}
    onblur={() => { focused = false; activeIndex = -1; }}
    onkeydown={handleKey}
  />
  {#if matches.length}
    <div class="suggestions" id={`${id}-results`} role="listbox" aria-label={`${label} station suggestions`}>
      {#each matches as match, index (match.key)}
        <button
          id={`${id}-option-${index}`}
          type="button"
          role="option"
          tabindex="-1"
          aria-selected={index === activeIndex}
          onmousedown={(event) => event.preventDefault()}
          onclick={() => choose(match)}
        >
          <span>{match.info.name}</span>
          <small>
            <StationModeIcons modes={match.info.modes} />
            <span>{formatZoneDisplay(match.info)}</span>
          </small>
        </button>
      {/each}
    </div>
  {:else if searching}
    <div class="suggestions empty" role="status">No matching stations.</div>
  {/if}
</div>

<style>
  .station-field {
    position: relative;
    min-width: 0;
    display: grid;
    gap: 0.4rem;
  }

  label {
    color: var(--color-text-secondary);
    font-size: 0.8rem;
    font-weight: 650;
  }

  input { width: 100%; min-height: 44px; font-size: 1rem; }

  .suggestions {
    position: absolute;
    z-index: 3;
    inset: calc(100% + 0.35rem) 0 auto;
    border: 1px solid var(--color-border);
    border-radius: 10px;
    background: var(--color-bg-secondary);
    box-shadow: 0 12px 26px rgb(0 0 0 / 30%);
  }

  .suggestions button {
    display: grid;
    gap: 0.12rem;
    width: 100%;
    min-height: 44px;
    padding: 0.55rem 0.7rem;
    border-radius: 8px;
    text-align: left;
    font-size: 0.85rem;
    overflow-wrap: anywhere;
  }

  .suggestions button:hover,
  .suggestions [aria-selected="true"] { background: var(--color-bg-glass-hover); }

  .suggestions small,
  .empty { color: var(--color-text-secondary); font-size: 0.75rem; }

  .suggestions small { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; }

  .empty { padding: 0.7rem; }
</style>

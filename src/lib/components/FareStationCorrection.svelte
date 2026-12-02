<script lang="ts">
  import type { FareCorrectionReason, FareStations } from '$lib/engine/fareStations';

  let { original, corrected, reason, restore, undo, usingOriginal = false }: {
    original: FareStations;
    corrected: FareStations;
    reason?: FareCorrectionReason;
    restore?: () => void;
    undo?: () => void;
    usingOriginal?: boolean;
  } = $props();

  const explanationId = $props.id();
  let explanation = $state<HTMLElement>();
  let trigger = $state<HTMLButtonElement>();
  let showExplanation = $state(false);

  function positionExplanation() {
    if (!explanation || !trigger) return;
    const anchor = trigger.getBoundingClientRect();
    const { width, height } = explanation.getBoundingClientRect();
    const gap = 8;
    const left = Math.max(gap, Math.min(anchor.left, window.innerWidth - width - gap));
    const below = anchor.bottom + gap;
    const top = below + height <= window.innerHeight - gap ? below : Math.max(gap, anchor.top - height - gap);
    explanation.style.left = `${left}px`;
    explanation.style.top = `${top}px`;
  }

  $effect(() => {
    if (!showExplanation) return;
    const close = () => explanation?.hidePopover();
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  });
  let changes = $derived([
    original.from.info.naptanId !== corrected.from.info.naptanId ? original.from.info.name : '',
    original.to.info.naptanId !== corrected.to.info.naptanId ? original.to.info.name : '',
  ].filter(Boolean).join(' to '));
</script>

{#if changes}
  <div class="station-correction">
    <span role="status">{usingOriginal ? 'Using your original selection.' : `Originally selected ${changes}.`}</span>
    <div class="correction-actions">
      <button
        type="button"
        bind:this={trigger}
        class="why"
        aria-label="Why was the station changed?"
        aria-expanded={showExplanation}
        aria-controls={explanationId}
        popovertarget={explanationId}
        onkeydown={event => {
          if (event.key === 'Escape' && explanation?.matches(':popover-open')) {
            event.stopPropagation();
            explanation.hidePopover();
          }
        }}
      >
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <circle cx="10" cy="10" r="7.5" />
          <path d="M10 9v4.5m0-7v.1" stroke-linecap="round" />
        </svg>
      </button>
      {#if restore}
        <button type="button" onclick={usingOriginal ? undo : restore}>{usingOriginal ? 'Undo' : 'Use original'}</button>
      {/if}
    </div>
    <div
      bind:this={explanation}
      class="correction-explanation"
      id={explanationId}
      popover="auto"
      ontoggle={event => {
        showExplanation = event.currentTarget.matches(':popover-open');
        if (showExplanation) positionExplanation();
      }}
    >
        {#if reason === 'cheaper'}
          TfL quoted a lower fare using another entry for the same station.
        {:else if reason === 'fare_available'}
          TfL found a fare using another entry for the same station. The original selection was missing a fare.
        {:else}
          TfL found a cheaper or available fare using another entry for the same station.
        {/if}
    </div>
  </div>
{/if}

<style>
  .station-correction {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.2rem 0.5rem;
    color: var(--color-text-secondary);
    font-size: 0.8125rem;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .correction-actions {
    display: flex;
    align-items: flex-start;
    flex-wrap: wrap;
    gap: 0.2rem 0.35rem;
    max-width: 100%;
  }

  button.why {
    display: grid;
    place-items: center;
    width: 32px;
    border-color: transparent;
    padding: 0;
    background: transparent;
    color: var(--color-oyster-blue-light);
  }

  button.why:hover { background: var(--color-bg-glass-hover); }

  .why svg { width: 17px; height: 17px; }

  .correction-explanation {
    position: fixed;
    inset: auto;
    width: min(17rem, calc(100vw - 16px));
    margin: 0;
    padding: 0.65rem 0.8rem;
    border: 1px solid var(--color-border-accent);
    border-radius: 8px;
    background: var(--color-bg-secondary);
    color: var(--color-text-primary);
    font: inherit;
    box-shadow: 0 6px 20px rgb(0 0 0 / 0.35);
  }

  button {
    min-height: 32px;
    padding: 0.25rem 0.55rem;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    background: var(--color-bg-glass);
    color: var(--color-text-primary);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  button:hover {
    border-color: var(--color-border-accent);
    background: var(--color-bg-glass-hover);
  }
</style>

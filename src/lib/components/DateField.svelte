<script lang="ts">
  import { tick } from 'svelte';
  import { formatLocalDate, parseLocalDate } from '$lib/data/fareData';
  import { controlPopup } from '$lib/actions/controlPopup';

  let { id, label, value, min, max, onchange }: {
    id: string;
    label: string;
    value: string;
    min: string;
    max: string;
    onchange: (date: string) => void;
  } = $props();

  let trigger: HTMLButtonElement;
  let panel: HTMLDivElement;
  let open = $state(false);
  let month = $state(new Date());
  let focused = $state('');
  let entry = $state('');
  let error = $state('');
  const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
  const displayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const fullFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' });
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const days = $derived.by(() => {
    const year = month.getFullYear();
    const index = month.getMonth();
    const offset = (month.getDay() + 6) % 7;
    const count = new Date(year, index + 1, 0).getDate();
    return Array.from({ length: 42 }, (_, cell) => {
      const day = cell - offset + 1;
      return day >= 1 && day <= count ? { day, date: formatLocalDate(new Date(year, index, day)) } : null;
    });
  });

  function showDate(date: string) {
    const local = parseLocalDate(date);
    month = new Date(local.getFullYear(), local.getMonth(), 1);
    focused = date;
  }

  function handleToggle(event: ToggleEvent) {
    open = event.newState === 'open';
    if (open) {
      const date = value || formatLocalDate(new Date());
      showDate(date < min ? min : date > max ? max : date);
      entry = value.split('-').reverse().join('/');
      error = '';
      void tick().then(() => {
        if (open) document.getElementById(`${id}-day-${focused}`)?.focus();
      });
    }
  }

  function selectDate(date: string) {
    onchange(date);
    panel.hidePopover();
    trigger.focus();
  }

  function applyDate() {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(entry.trim());
    if (match) {
      const [, day, month, year] = match;
      const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      const parsed = parseLocalDate(date);
      if (formatLocalDate(parsed) === date && date >= min && date <= max) {
        selectDate(date);
        return;
      }
    }
    error = `Enter a date from ${displayFormat.format(parseLocalDate(min))} to ${displayFormat.format(parseLocalDate(max))} (DD/MM/YYYY).`;
  }

  function shiftMonth(offset: number) {
    const date = formatLocalDate(new Date(month.getFullYear(), month.getMonth() + offset, 1));
    showDate(date < min ? min : date);
  }

  async function moveDay(event: KeyboardEvent, date: string) {
    const local = parseLocalDate(date);
    const weekDay = (local.getDay() + 6) % 7;
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekDay, End: 6 - weekDay };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    local.setDate(local.getDate() + offset);
    const next = formatLocalDate(local);
    showDate(next < min ? min : next > max ? max : next);
    await tick();
    document.getElementById(`${id}-day-${focused}`)?.focus();
  }
</script>

<button
  type="button"
  {id}
  class="input-field control-trigger"
  aria-label={`${label}: ${value ? displayFormat.format(parseLocalDate(value)) : 'Choose a date'}`}
  aria-haspopup="dialog"
  aria-expanded={open}
  aria-controls={`${id}-calendar`}
  popovertarget={`${id}-calendar`}
  bind:this={trigger}
>
  <span>{value ? displayFormat.format(parseLocalDate(value)) : 'Choose a date'}</span>
  <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
</button>

<div
  id={`${id}-calendar`}
  class="control-popup calendar"
  role="dialog"
  tabindex="-1"
  aria-label={label}
  popover="auto"
  bind:this={panel}
  use:controlPopup={{ triggerId: id, width: 340 }}
  onbeforetoggle={handleToggle}
  onkeydown={(event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    panel.hidePopover();
    trigger.focus();
  }}
  onfocusout={(event) => {
    if (event.relatedTarget instanceof Node && event.relatedTarget !== trigger && !panel.contains(event.relatedTarget)) panel.hidePopover();
  }}
>
  <div class="calendar-header">
    <button type="button" class="calendar-step" aria-label="Previous month" disabled={formatLocalDate(month).slice(0, 7) <= min.slice(0, 7)} onclick={() => shiftMonth(-1)}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6" /></svg>
    </button>
    <span aria-live="polite">{monthFormat.format(month)}</span>
    <button type="button" class="calendar-step" aria-label="Next month" disabled={formatLocalDate(month).slice(0, 7) >= max.slice(0, 7)} onclick={() => shiftMonth(1)}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6" /></svg>
    </button>
  </div>
  <div class="calendar-days">
    {#each weekdays as weekday}<span class="weekday">{weekday}</span>{/each}
    {#each days as cell}
      {#if cell}
        <button
          type="button"
          class="calendar-day"
          id={`${id}-day-${cell.date}`}
          aria-label={fullFormat.format(parseLocalDate(cell.date))}
          aria-pressed={cell.date === value}
          aria-current={cell.date === formatLocalDate(new Date()) ? 'date' : undefined}
          disabled={cell.date < min || cell.date > max}
          tabindex={cell.date === focused ? 0 : -1}
          onkeydown={(event) => moveDay(event, cell.date)}
          onclick={() => selectDate(cell.date)}
        >{cell.day}</button>
      {:else}
        <span></span>
      {/if}
    {/each}
  </div>
  <div class="date-entry">
    <label for={`${id}-entry`}>Enter a date</label>
    <div class="entry-row">
      <input
        id={`${id}-entry`}
        class="input-field"
        type="text"
        placeholder="DD/MM/YYYY"
        autocomplete="off"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        bind:value={entry}
        oninput={() => error = ''}
        onkeydown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          applyDate();
        }}
      />
      <button type="button" class="btn-secondary" onclick={applyDate}>Apply</button>
    </div>
    {#if error}<span id={`${id}-error`} role="alert">{error}</span>{/if}
  </div>
</div>

<style>
  .calendar { padding: 0.65rem; }
  .calendar-header, .entry-row { display: flex; align-items: center; gap: 0.5rem; }
  .calendar-header { justify-content: space-between; font-weight: 650; }
  .calendar-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; margin-top: 0.4rem; }
  .weekday { text-align: center; color: var(--color-text-secondary); font-size: 0.75rem; padding: 0.35rem 0; }
  .calendar-step, .calendar-day { min-height: 2.5rem; border-radius: 6px; color: inherit; cursor: pointer; }
  .calendar-step { display: grid; place-items: center; width: 2.5rem; }
  .calendar-step:hover:not(:disabled), .calendar-day:hover:not(:disabled) { background: var(--color-bg-glass-hover); }
  .calendar-day[aria-current="date"] { box-shadow: inset 0 0 0 1px var(--color-oyster-blue); }
  .calendar-day[aria-pressed="true"] { background: var(--color-oyster-blue-dark); color: white; font-weight: 650; }
  .calendar-day[aria-pressed="true"]:hover { background: var(--color-oyster-blue-dark); }
  .calendar-step:disabled, .calendar-day:disabled { opacity: 0.35; cursor: default; }
  .date-entry { display: grid; gap: 0.35rem; padding-top: 0.55rem; border-top: 1px solid var(--color-border); margin-top: 0.4rem; }
  .date-entry label { color: var(--color-text-secondary); }
  .date-entry .input-field { min-width: 0; font-size: 1rem; }
  .date-entry [role="alert"] { color: #fda4af; }
</style>

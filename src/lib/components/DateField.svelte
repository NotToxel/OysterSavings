<script lang="ts">
  import SelectField from './SelectField.svelte';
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
  let choosingPeriod = $state(false);
  let entry = $state('');
  let error = $state('');
  const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
  const displayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const fullFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' });
  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long' });
  const today = formatLocalDate(new Date());
  const year = $derived(month.getFullYear());
  const monthIndex = $derived(month.getMonth());
  const monthKey = $derived(formatLocalDate(month).slice(0, 7));
  const firstYear = $derived(parseLocalDate(min).getFullYear());
  const lastYear = $derived(parseLocalDate(max).getFullYear());
  const years = $derived(Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
    const value = firstYear + index;
    return { value, label: String(value) };
  }));
  const months = $derived(Array.from({ length: 12 }, (_, value) => {
    const date = new Date(year, value, 1);
    return { value, label: monthName.format(date), key: formatLocalDate(date).slice(0, 7) };
  }).filter(({ key }) => key >= min.slice(0, 7) && key <= max.slice(0, 7)));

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

  function showDate(requested: string) {
    const date = requested < min ? min : requested > max ? max : requested;
    const local = parseLocalDate(date);
    month = new Date(local.getFullYear(), local.getMonth(), 1);
    focused = date;
  }

  function handleToggle(event: ToggleEvent) {
    open = event.newState === 'open';
    if (open) {
      choosingPeriod = false;
      showDate(value || today);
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

  function changePeriod(targetYear: number, targetMonth: number) {
    const day = parseLocalDate(focused).getDate();
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    showDate(formatLocalDate(new Date(targetYear, targetMonth, Math.min(day, lastDay))));
  }

  async function togglePeriod() {
    choosingPeriod = !choosingPeriod;
    await tick();
    document.getElementById(choosingPeriod ? `${id}-year` : `${id}-period-toggle`)?.focus();
  }

  async function moveDay(event: KeyboardEvent, date: string) {
    const local = parseLocalDate(date);
    const weekDay = (local.getDay() + 6) % 7;
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekDay, End: 6 - weekDay };
    const offset = offsets[event.key];
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      const step = event.key === 'PageUp' ? -1 : 1;
      changePeriod(year + (event.shiftKey ? step : 0), monthIndex + (event.shiftKey ? 0 : step));
    } else if (offset !== undefined) {
      local.setDate(local.getDate() + offset);
      showDate(formatLocalDate(local));
    } else {
      return;
    }
    event.preventDefault();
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
    <button type="button" class="calendar-step" aria-label="Previous month" aria-disabled={monthKey <= min.slice(0, 7)} onclick={() => { if (monthKey > min.slice(0, 7)) changePeriod(year, monthIndex - 1); }}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6" /></svg>
    </button>
    <button type="button" class="period-toggle" id={`${id}-period-toggle`} aria-expanded={choosingPeriod}
      aria-controls={`${id}-period-controls`} onclick={togglePeriod}>
      <span id={`${id}-month-heading`} aria-live="polite">{monthFormat.format(month)}</span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </button>
    <button type="button" class="calendar-step" aria-label="Next month" aria-disabled={monthKey >= max.slice(0, 7)} onclick={() => { if (monthKey < max.slice(0, 7)) changePeriod(year, monthIndex + 1); }}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6" /></svg>
    </button>
  </div>
  <div id={`${id}-period-controls`} hidden={!choosingPeriod}>
    <div class="period-fields">
      <label for={`${id}-month`}>Month
        <SelectField id={`${id}-month`} value={monthIndex} options={months} onchange={(index) => changePeriod(year, index)} />
      </label>
      <label for={`${id}-year`}>Year
        <SelectField id={`${id}-year`} value={year} options={years} onchange={(nextYear) => changePeriod(nextYear, monthIndex)} />
      </label>
    </div>
  </div>
  <table class="calendar-days" role="grid" aria-labelledby={`${id}-month-heading`}>
    <thead><tr>
      {#each weekdays as weekday}<th scope="col" abbr={weekday}>{weekday.slice(0, 3)}</th>{/each}
    </tr></thead>
    <tbody>
      {#each Array(6) as _, week}
        <tr>
          {#each days.slice(week * 7, week * 7 + 7) as cell}
            <td aria-selected={cell ? cell.date === value : undefined}>
              {#if cell}
                <button
                  type="button"
                  class="calendar-day"
                  id={`${id}-day-${cell.date}`}
                  aria-label={fullFormat.format(parseLocalDate(cell.date))}
                  aria-current={cell.date === today ? 'date' : undefined}
                  disabled={cell.date < min || cell.date > max}
                  tabindex={cell.date === focused ? 0 : -1}
                  onfocus={() => focused = cell.date}
                  onkeydown={(event) => moveDay(event, cell.date)}
                  onclick={() => selectDate(cell.date)}
                >{cell.day}</button>
              {/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
  <div class="date-entry">
    <label for={`${id}-entry`}>Enter a date</label>
    <span class="date-format" id={`${id}-format`}>DD/MM/YYYY</span>
    <div class="entry-row">
      <input
        id={`${id}-entry`}
        class="input-field"
        type="text"
        autocomplete="off"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-format ${id}-error` : `${id}-format`}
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
  .calendar-days { width: 100%; table-layout: fixed; border-spacing: 2px; margin-top: 0.4rem; }
  .calendar-days th { color: var(--color-text-secondary); font-size: 0.75rem; padding: 0.35rem 0; }
  .calendar-days td { height: 2.5rem; padding: 0; }
  .calendar-step, .period-toggle, .calendar-day { border-radius: 8px; color: inherit; cursor: pointer; }
  .calendar-step, .period-toggle {
    min-height: 44px;
    border: 1px solid var(--color-border);
    background: var(--color-bg-glass);
  }
  .calendar-step { display: grid; place-items: center; min-width: 44px; }
  .period-toggle { display: flex; flex: 1; align-items: center; justify-content: center; gap: 0.4rem; padding: 0.25rem; }
  .period-toggle svg { flex-shrink: 0; }
  .period-toggle[aria-expanded="true"] svg { transform: rotate(180deg); }
  .period-fields { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 0.5rem; padding: 0.65rem 0 0.35rem; }
  .period-fields label { display: grid; gap: 0.25rem; color: var(--color-text-secondary); }
  .calendar-day { width: 100%; min-height: 2.5rem; font-variant-numeric: tabular-nums; }
  .calendar :is(button, input):focus-visible { outline: 2px solid var(--color-oyster-blue-light); outline-offset: -2px; }
  .calendar-step:hover:not([aria-disabled="true"]), .period-toggle:hover, .calendar-day:hover:not(:disabled) { background: var(--color-bg-glass-hover); }
  .calendar-day[aria-current="date"] { border: 1px solid var(--color-oyster-blue-light); }
  [aria-selected="true"] .calendar-day { background: var(--color-oyster-blue-dark); color: white; font-weight: 650; }
  [aria-selected="true"] .calendar-day:hover { background: var(--color-oyster-blue-dark); }
  .calendar-step[aria-disabled="true"], .calendar-day:disabled { opacity: 0.4; cursor: default; }
  .date-format { color: var(--color-text-secondary); font-size: 0.75rem; }
  .date-entry { display: grid; gap: 0.35rem; padding-top: 0.55rem; border-top: 1px solid var(--color-border); margin-top: 0.4rem; }
  .date-entry label { color: var(--color-text-secondary); }
  .date-entry .input-field { min-width: 0; font-size: 1rem; }
  .date-entry [role="alert"] { color: #fda4af; }
</style>

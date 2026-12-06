<script lang="ts" generics="Value extends string | number">
  import { tick } from 'svelte';
  import { controlPopup } from '$lib/actions/controlPopup';

  let {
    id, options, value = $bindable(), disabled = false, onchange,
    class: className = '', style,
  }: {
    id: string;
    options: readonly { value: Value; label: string }[];
    value?: Value;
    disabled?: boolean;
    onchange?: (value: Value) => void;
    class?: string;
    style?: string;
  } = $props();

  let trigger: HTMLButtonElement;
  let panel: HTMLDivElement;
  let open = $state(false);
  let active = $state(0);
  let search = '';
  let lastKey = 0;
  const selected = $derived(options.findIndex(option => option.value === value));

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    panel.hidePopover();
    trigger.focus();
    if (option.value === value) return;
    value = option.value;
    onchange?.(option.value);
  }

  async function highlight(index: number) {
    active = index;
    await tick();
    document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: 'nearest' });
  }

  function handleToggle(event: ToggleEvent) {
    open = event.newState === 'open';
    if (open) {
      search = '';
      void tick().then(() => {
        if (!open) return;
        panel.focus({ preventScroll: true });
        void highlight(Math.max(0, selected));
      });
    }
  }

  function handleListKey(event: KeyboardEvent) {
    switch (event.key) {
      case 'Escape':
        event.stopPropagation();
        panel.hidePopover();
        trigger.focus();
        break;
      case 'Enter':
      case ' ':
        choose(active);
        break;
      case 'ArrowDown':
        void highlight(Math.min(active + 1, options.length - 1));
        break;
      case 'ArrowUp':
        void highlight(Math.max(0, active - 1));
        break;
      case 'Home':
        void highlight(0);
        break;
      case 'End':
        void highlight(options.length - 1);
        break;
      default: {
        if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.timeStamp - lastKey > 650) search = '';
        lastKey = event.timeStamp;
        const letter = event.key.toLocaleLowerCase();
        search += letter;
        const repeated = [...search].every(key => key === letter);
        const query = repeated ? letter : search;
        const start = repeated ? active + 1 : active;
        for (let offset = 0; offset < options.length; offset++) {
          const index = (start + offset) % options.length;
          if (options[index].label.toLocaleLowerCase().startsWith(query)) {
            void highlight(index);
            break;
          }
        }
      }
    }
    event.preventDefault();
  }
</script>

<button
  type="button"
  {id}
  class="input-field control-trigger {className}"
  {style}
  disabled={disabled || !options.length}
  aria-haspopup="listbox"
  aria-expanded={open}
  aria-controls={`${id}-list`}
  popovertarget={`${id}-list`}
  bind:this={trigger}
  onkeydown={(event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    panel.showPopover({ source: trigger });
  }}
>
  <span>{options[selected]?.label ?? 'Choose an option'}</span>
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>
</button>

<div
  id={`${id}-list`}
  class="control-popup option-list"
  role="listbox"
  aria-labelledby={id}
  aria-activedescendant={options.length ? `${id}-option-${active}` : undefined}
  tabindex="-1"
  popover="auto"
  bind:this={panel}
  use:controlPopup={{ triggerId: id }}
  onbeforetoggle={handleToggle}
  onkeydown={handleListKey}
  onfocusout={(event) => {
    if (event.relatedTarget instanceof Node && event.relatedTarget !== trigger && !panel.contains(event.relatedTarget)) panel.hidePopover();
  }}
>
  {#each options as option, index (option.value)}
    <button
      type="button"
      id={`${id}-option-${index}`}
      class="control-option"
      class:highlighted={active === index}
      role="option"
      tabindex="-1"
      aria-selected={value === option.value}
      onclick={() => choose(index)}
      onmousedown={(event) => event.preventDefault()}
    >
      <span>{option.label}</span>
      {#if value === option.value}
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6" /></svg>
      {/if}
    </button>
  {/each}
</div>

<style>
  .option-list { padding: 0.25rem; }
  .control-option {
    display: flex;
    width: 100%;
    text-align: left;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    min-height: 2.75rem;
    padding: 0.45rem 0.6rem;
    border-radius: 6px;
    cursor: pointer;
    overflow-wrap: anywhere;
  }
  .control-option[aria-selected="true"] { color: var(--color-oyster-blue-light); font-weight: 600; }
  .control-option.highlighted, .control-option:hover { background: var(--color-bg-glass-hover); }
  .control-option svg { flex-shrink: 0; }
</style>

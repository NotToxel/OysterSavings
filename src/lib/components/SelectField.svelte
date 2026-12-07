<script lang="ts" generics="Value extends string | number">
  let {
    id, options, value = $bindable(), disabled = false, onchange,
    class: className = '', style, ariaLabelledby,
  }: {
    id: string;
    options: readonly { value: Value; label: string }[];
    value?: Value;
    disabled?: boolean;
    onchange?: (value: Value) => void;
    class?: string;
    style?: string;
    ariaLabelledby?: string;
  } = $props();

  const hasSelection = $derived(options.some(option => option.value === value));
</script>

<select
  {id}
  class="input-field {className}"
  {style}
  aria-labelledby={ariaLabelledby}
  disabled={disabled || !options.length}
  value={hasSelection ? value : undefined}
  onchange={(event) => {
    const option = options[event.currentTarget.selectedIndex - Number(!hasSelection)];
    if (!option || option.value === value) return;
    value = option.value;
    onchange?.(option.value);
  }}
>
  {#if !hasSelection}<option value={undefined} disabled>Choose an option</option>{/if}
  {#each options as option (option.value)}
    <option value={option.value}>{option.label}</option>
  {/each}
</select>

<style>
  select {
    min-width: 0;
    min-height: 44px;
    color-scheme: dark;
    cursor: pointer;
  }

  select:disabled { cursor: default; opacity: 0.5; }
  select:focus-visible { outline: 2px solid var(--color-oyster-blue-light); outline-offset: 2px; }
</style>

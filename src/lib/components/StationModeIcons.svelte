<script lang="ts">
  import { getModeBadges, type StationInfo } from '$lib/data/stationService';

  let { modes }: { modes: StationInfo['modes'] } = $props();
  const icons = {
    underground: '/images/underground.svg',
    elizabeth: '/images/elizabeth.svg',
    national_rail: '/images/national_rail.svg',
    overground: '/images/overground.svg',
    dlr: '/images/dlr.svg',
    tram: null,
  };
  let labels = $derived(getModeBadges(modes));
</script>

{#each modes as mode, index (mode)}
  {#if icons[mode]}
    <img src={icons[mode]} alt={labels[index]} title={labels[index]} />
  {:else}
    <span>{labels[index]}</span>
  {/if}
{/each}

<style>
  img {
    width: auto;
    height: 14px;
    object-fit: contain;
    flex-shrink: 0;
    vertical-align: middle;
  }
</style>

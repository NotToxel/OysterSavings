<script lang="ts">
  import './layout.css';
  import { onMount } from 'svelte';
  import { goto, afterNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { navigating, page } from '$app/state';
  import ViewLoading from '$lib/components/ViewLoading.svelte';
  import { navigation, legacyRoutes } from '$lib/navigation';
  import { hasData, isDemoMode, resetData, reportGeneratedAt, cards, weeklyCapResults } from '$lib/stores/stores';
  import { TFL_FARES_LAST_ROSE } from '$lib/data/fareData';

  let { children } = $props();

  const loadingViews = {
    '/analysis': 'analysis',
    '/compare': 'compare',
    '/planner': 'planner',
    '/help': 'faq',
  } as const;
  type LoadingView = (typeof loadingViews)[keyof typeof loadingViews];
  let pendingPath = $derived(
    navigating.to?.route.id && navigating.to.url.pathname !== page.url.pathname
      ? navigating.to.url.pathname
      : undefined
  );
  let loadingPage = $state<LoadingView>();

  $effect(() => {
    const route = navigating.to?.route.id as keyof typeof loadingViews | null | undefined;
    const view = pendingPath && route ? loadingViews[route] : undefined;
    loadingPage = undefined;
    if (!view) return;
    const timer = window.setTimeout(() => { loadingPage = view; }, 160);
    return () => window.clearTimeout(timer);
  });

  onMount(() => {
    function migrateLegacyLink() {
      const key = window.location.hash.slice(1);
      const target = Object.hasOwn(legacyRoutes, key) ? legacyRoutes[key] : undefined;
      if (target) void goto(resolve(target), { replaceState: true });
    }
    migrateLegacyLink();
    window.addEventListener('hashchange', migrateLegacyLink);
    return () => window.removeEventListener('hashchange', migrateLegacyLink);
  });

  afterNavigate(({ from, to }) => {
    if (!from?.url || from.url.pathname === to?.url?.pathname) return;
    const title = document.querySelector<HTMLElement>('main h1');
    title?.setAttribute('tabindex', '-1');
    title?.focus({ preventScroll: true });
  });

  async function handleExitDemo() {
    await goto(resolve('/'));
    resetData();
  }

  function formatDateTime(isoString: string) {
    if (!isoString) return 'N/A';
    try {
      const date = new Date(isoString);
      if (isNaN(date.getTime())) return isoString;
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      const hr = String(date.getHours()).padStart(2, '0');
      const min = String(date.getMinutes()).padStart(2, '0');
      const sec = String(date.getSeconds()).padStart(2, '0');
      return `${y}-${m}-${d} ${hr}:${min}:${sec}`;
    } catch (e) {
      return isoString;
    }
  }

  let buildTooltipText = $derived(
    `Report generated at: ${formatDateTime($reportGeneratedAt)}\n` +
    `Build date: ${formatDateTime(__BUILD_DATE__)}\n` +
    `Version: v${__BUILD_VERSION__}`
  );
</script>

<svelte:head>
  <title>OysterSavings — TfL Fare & Discount Optimizer</title>
  <meta name="description" content="Analyze your TfL Oyster travel history, discover missed discount savings, and forecast the most cost-effective ticket combinations." />
</svelte:head>

<div class="app-container" class:demo-active={$isDemoMode}>
  <!-- Top nav bar -->
  <header class="top-bar">
    {#if $isDemoMode}
      <div class="demo-banner">
        <p>
          <strong>Demo mode</strong>
          <span>· {$cards.length > 1 ? `${$cards.length} sample cards` : `${$weeklyCapResults.length} weeks of sample travel`}</span>
        </p>
        <button type="button" class="btn-demo-exit" onclick={handleExitDemo}>
          Exit Demo
        </button>
      </div>
    {/if}
    <div class="top-bar-inner max-md:flex-wrap max-md:justify-center">
      <a class="logo" aria-label="OysterSavings overview" href={resolve('/')}>
        <span class="logo-icon" aria-hidden="true">🦪</span>
        <span class="logo-text">Oyster<span class="logo-accent">Savings</span></span>
      </a>

      <nav class="nav-pills" aria-label="Main navigation">
        {#each navigation as item}
          {#if $hasData || (item.href !== '/analysis/' && item.href !== '/compare/')}
          <a
            class="nav-pill"
            class:active={page.url.pathname === resolve(item.href)}
            class:pending={pendingPath === resolve(item.href)}
            aria-current={page.url.pathname === resolve(item.href) ? 'page' : undefined}
            href={resolve(item.href)}
          >
            <svg class="nav-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d={item.iconPath} />
            </svg>
            <span class="nav-label">{item.label}</span>
          </a>
          {/if}
        {/each}
      </nav>

    </div>
  </header>

  <!-- Main content -->
  <main class="main-content max-md:p-4" tabindex="-1">
    <div hidden={Boolean(pendingPath && loadingPage)}>
      {@render children()}
    </div>
    {#if pendingPath && loadingPage}
      <ViewLoading page={loadingPage} />
    {/if}
  </main>

  <!-- Footer -->
  <footer class="app-footer">
    <p>Privacy protected: the only network requests made by this application are directly to TfL.</p>
    <p><a href="https://github.com/NotToxel/OysterSavings" target="_blank" rel="noopener noreferrer">View source on GitHub</a></p>
    <p class="footer-disclaimer">
      Powered by TfL Open Data. This website is not affiliated with Transport for London.
    </p>
    <p class="fare-data-version">
      TfL bus and tram fares updated {TFL_FARES_LAST_ROSE}
      <span class="footer-version-tag">v{__BUILD_VERSION__}</span>
    </p>
    <p class="footer-copyright">
      &copy; 2026 OysterSavings. Licensed under AGPL-3.0.
    </p>
    {#if $hasData}
      <div class="report-meta-footer">
        <span>Generated with <a href={resolve('/')} class="footer-link">OysterSavings</a></span>
        <span class="meta-divider">•</span>
        <div class="meta-build-info tooltip" data-tooltip={buildTooltipText}>
          <svg class="footer-github-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
          </svg>
          <span class="build-text">build {__COMMIT_HASH__}</span>
        </div>
      </div>
    {/if}
  </footer>
</div>

<style>
  .app-container {
    position: relative;
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  /* Top bar */
  .top-bar {
    position: sticky;
    top: 0;
    z-index: 50;
    background: #0a0f1b;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }

  .top-bar-inner {
    max-width: 1400px;
    margin: 0 auto;
    padding: 0.75rem 1.5rem;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 1rem;
  }

  .logo {
    text-decoration: none;
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    background: none;
    border: none;
    cursor: pointer;
    padding: 0;
    justify-self: start;
  }

  .logo-icon {
    font-size: 1.5rem;
  }

  .logo-text {
    font-size: 1.15rem;
    font-weight: 800;
    color: var(--color-text-primary);
    letter-spacing: -0.02em;
  }

  .logo-accent {
    color: var(--color-oyster-blue-light);
  }

  .nav-pills {
    display: flex;
    gap: 4px;
    background: rgba(255, 255, 255, 0.03);
    border-radius: 12px;
    padding: 4px;
    justify-self: center;
  }

  .nav-pill {
    text-decoration: none;
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.5rem 1rem;
    border-radius: 8px;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--color-text-secondary);
    background: transparent;
    border: none;
    cursor: pointer;
    transition: color 0.2s ease, background-color 0.2s ease;
    white-space: nowrap;
  }

  .nav-pill:hover:not(.active) {
    color: var(--color-text-primary);
    background: rgba(255, 255, 255, 0.05);
  }

  .nav-pill.active {
    color: white;
    background: var(--color-oyster-blue-dark);
  }

  .nav-icon {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .nav-pill:focus-visible, .logo:focus-visible {
    outline: 2px solid var(--color-oyster-blue-light);
    outline-offset: 3px;
  }

  /* Main content */
  .main-content {
    flex: 1;
    position: relative;
    max-width: 1400px;
    margin: 0 auto;
    padding: 2rem 1.5rem;
    width: 100%;
  }

  .main-content:focus,
  .main-content :global(h1[tabindex="-1"]:focus) {
    outline: none;
  }

  /* Footer */
  .app-footer {
    position: relative;
    text-align: center;
    padding: 1.5rem;
    color: var(--color-text-muted);
    font-size: 0.75rem;
    border-top: 1px solid rgba(255, 255, 255, 0.04);
  }


  /* Demo banner */
  .demo-active { --demo-banner-clearance: 3.25rem; }

  .demo-banner {
    background: linear-gradient(90deg, #124063, var(--color-elizabeth-purple));
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    color: white;
    padding: 0.2rem clamp(1rem, 3vw, 1.5rem);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.8rem;
  }

  .demo-banner p { min-width: 0; }
  .demo-banner p span { color: #e2e8f0; }

  .btn-demo-exit {
    flex-shrink: 0;
    min-height: 44px;
    background: rgba(255, 255, 255, 0.15);
    border: 1px solid rgba(255, 255, 255, 0.25);
    color: white;
    padding: 0.25rem 0.75rem;
    border-radius: 6px;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 0.2s ease, border-color 0.2s ease;
    white-space: nowrap;
  }

  .btn-demo-exit:hover {
    background: rgba(255, 255, 255, 0.3);
    border-color: white;
  }


  .report-meta-footer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    margin-top: 0.5rem;
    font-size: 0.75rem;
    color: var(--color-text-secondary);
  }

  .footer-link {
    color: var(--color-oyster-blue);
    text-decoration: none;
    font-weight: 500;
  }

  .footer-link:hover {
    text-decoration: underline;
  }

  .meta-divider {
    color: var(--color-text-muted);
  }

  .meta-build-info {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    cursor: default;
    color: var(--color-text-muted);
    transition: color 0.2s ease;
  }

  .meta-build-info:hover {
    color: var(--color-text-secondary);
  }

  .footer-github-icon {
    opacity: 1;
  }

  .meta-build-info:hover .footer-github-icon {
    opacity: 1;
  }

  .build-text {
    font-family: monospace;
    font-size: 0.7rem;
  }

  .footer-version-tag {
    font-size: 0.65rem;
    font-weight: 500;
    color: var(--color-text-muted);
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    padding: 0.08rem 0.35rem;
    border-radius: 4px;
    margin-left: 0.4rem;
    font-family: monospace;
    letter-spacing: normal;
    display: inline-block;
    vertical-align: middle;
  }

  .fare-data-version {
    margin-top: 0.25rem;
    color: var(--color-text-muted);
    font-size: 0.75rem;
    opacity: 1;
  }

  .footer-copyright {
    margin-top: 0.25rem;
    color: var(--color-text-muted);
    font-size: 0.7rem;
    opacity: 1;
  }

  .footer-disclaimer {
    margin-top: 0.25rem;
    color: var(--color-text-muted);
    font-size: 0.7rem;
    opacity: 1;
  }

  /* Override tooltip properties specifically for build metadata */
  :global(.meta-build-info.tooltip::after) {
    white-space: pre-line !important;
    overflow-wrap: anywhere;
    text-align: left !important;
    font-family: var(--font-sans);
    line-height: 1.6 !important;
    width: max-content !important;
    max-width: min(24rem, calc(100vw - 2rem)) !important;
    left: auto !important;
    right: 0;
    transform: none !important;
    padding: 0.5rem 0.85rem !important;
  }

  @media (max-width: 1100px) {
    .top-bar-inner {
      display: grid !important;
      grid-template-columns: 1fr !important;
      align-items: center !important;
      gap: 0.5rem !important;
      padding: 0.75rem 1rem !important;
    }
    .logo {
      display: flex !important;
      justify-content: center !important;
      margin: 0 auto !important;
    }
    .nav-pills {
      width: 100% !important;
      justify-content: center !important;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .nav-pills::-webkit-scrollbar {
      display: none;
    }
    .nav-pill {
      min-height: 44px;
      padding: 0.55rem 0.35rem;
      font-size: clamp(0.7rem, 3vw, 0.8rem);
      justify-content: center;
      flex: 1 1 auto;
    }

  }

  @media (max-width: 600px) {
    .nav-pill {
      flex-direction: column;
      gap: 4px;
      padding: 0.5rem 0.3rem;
    }
    .nav-icon {
      width: 16px;
      height: 16px;
    }
  }

  .nav-pill.pending {
    outline: 1px solid var(--color-oyster-blue);
    outline-offset: -1px;
  }
</style>

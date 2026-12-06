/** Keep a top-layer control aligned without clipping it inside cards and dialogs. */
export function controlPopup(panel: HTMLElement, { triggerId, width }: { triggerId: string; width?: number }) {
  function position() {
    const trigger = document.getElementById(triggerId);
    if (!trigger) return;
    const gap = 8;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const panelWidth = Math.min(width ?? rect.width, viewportWidth - 2 * gap);
    panel.style.width = `${panelWidth}px`;
    panel.style.left = `${Math.max(gap, Math.min(rect.left, viewportWidth - panelWidth - gap))}px`;
    const below = viewportHeight - rect.bottom - 2 * gap;
    const above = rect.top - 2 * gap;
    const placeAbove = below < (width ? 385 : 240) && above > below;
    panel.style.maxHeight = `${Math.max(0, placeAbove ? above : below)}px`;
    panel.style.top = placeAbove ? 'auto' : `${rect.bottom + gap}px`;
    panel.style.bottom = placeAbove ? `${viewportHeight - rect.top + gap}px` : 'auto';
  }

  function track(event: ToggleEvent) {
    if (event.newState === 'open') {
      position();
      window.addEventListener('resize', position);
      window.addEventListener('scroll', position, true);
    } else {
      stopTracking();
    }
  }

  function stopTracking() {
    window.removeEventListener('resize', position);
    window.removeEventListener('scroll', position, true);
  }

  panel.addEventListener('beforetoggle', track);
  return { destroy() {
    panel.removeEventListener('beforetoggle', track);
    stopTracking();
  } };
}

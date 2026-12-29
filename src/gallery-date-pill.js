/* ───────────────────────── media gallery date pill ───────────────────────── */

// The gallery is virtualized: only rows near the viewport exist, each absolutely placed with translateY.
// Header rows (date header + 5 tiles) are remembered by their offset so the pill still knows the period
// after its header has been scrolled out and removed. The cache resets when the width (and so the math) changes.
let hubPill = null;
let hubPillTimer = 0;
const hubCache = new WeakMap();

function hubLabel(grid, y) {
  let cache = hubCache.get(grid);
  if (!cache || cache.width !== grid.clientWidth) {
    cache = { width: grid.clientWidth, heads: new Map() };
    hubCache.set(grid, cache);
  }
  for (const row of grid.children) {
    if (row.childElementCount !== 2) continue;
    const head = row.firstElementChild;
    if (head.querySelector('[role="gridcell"]')) continue;
    const top = parseFloat(/translateY\(([-\d.]+)px\)/.exec(row.style.transform)?.[1]);
    if (!Number.isFinite(top)) continue;
    const text = [...head.children].map((e) => e.textContent.trim()).filter(Boolean).join(' · ');
    if (text) cache.heads.set(top, { text, height: head.offsetHeight });
  }
  let best = -Infinity;
  let label = '';
  // only once the header itself has left the view, otherwise the pill repeats what is on screen
  for (const [top, { text, height }] of cache.heads) {
    if (top + height <= y && top > best) { best = top; label = text; }
  }
  return label;
}

function hubPillHost() {
  if (!hubPill) {
    hubPill = document.createElement('div');
    hubPill.id = 'wr-hubpill';
    hubPill.attachShadow({ mode: 'open' }).innerHTML = `<style>
span { display: block; padding: 6px 14px; border-radius: 999px; white-space: nowrap;
background: var(--WDS-surface-elevated-emphasized, #242626); color: var(--WDS-content-default, #e6e9eb);
font: 600 13px/1.2 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
box-shadow: 0 8px 22px -6px rgba(0,0,0,.55), 0 0 0 1px var(--WDS-lines-outline-deemphasized, rgba(255,255,255,.07)); }
</style><span></span>`;
  }
  if (hubPill.parentNode !== document.body) document.body.append(hubPill);
  return hubPill;
}

document.addEventListener('scroll', (e) => {
  if (!settings.hubDatePill) return;
  const sc = e.target;
  if (!(sc instanceof Element) || !sc.closest('[data-testid="media-hub-modal"]')) return;
  const grid = sc.querySelector('[role="grid"]');
  if (!grid || !document.body) return;
  const offset = grid.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
  const label = hubLabel(grid, sc.scrollTop - offset);
  const pill = hubPillHost();
  const bar = sc.closest('[data-testid="popup-contents"]')?.firstElementChild;
  pill.style.setProperty('--wr-hubpill-top', `${(bar?.offsetHeight ?? 64) + 12}px`);
  clearTimeout(hubPillTimer);
  if (!label) { pill.removeAttribute('data-on'); return; }
  const span = pill.shadowRoot.querySelector('span');
  if (span.textContent !== label) span.textContent = label;
  pill.setAttribute('data-on', '');
  hubPillTimer = setTimeout(() => pill.removeAttribute('data-on'), 1300);
}, { capture: true, passive: true });

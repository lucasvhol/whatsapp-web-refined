/* ───────────────────────── panel resize grips ───────────────────────── */

// Three thin grips anchored to the chat list's right edge and the info panel's edges. While
// dragging, the new size goes into a CSS variable on <html> (no stylesheet rebuild per frame)
// and is saved to the setting on release.
const GRIPS = {
  list: { id: 'wr-grip-list', key: 'listWidth', axis: 'x', prop: '--wr-list-w' },
  info: { id: 'wr-grip-info', key: 'infoWidth', axis: 'x', prop: '--wr-info-w' },
  infoH: { id: 'wr-grip-info-h', key: 'infoHeight', axis: 'y', prop: '--wr-info-h' },
};
const gripHosts = {};
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

function gripBounds(kind) {
  const L = PANEL_LIMITS;
  const vw = window.innerWidth;
  const list = document.querySelector('#side')?.parentElement?.getBoundingClientRect();
  const info = document.querySelector(INFO_OPEN)?.getBoundingClientRect();
  const center = settings.infoLayout === 'center';
  if (kind === 'list') {
    const sideInfo = !center && info ? info.width : 0;
    return [AVATAR_LIST.width, vw - (list?.left ?? 0) - L.main - sideInfo];
  }
  if (kind === 'info') return center ? [L.info, vw - 32] : [L.info, vw - (list?.right ?? 0) - L.main];
  return [L.infoHeight, window.innerHeight - 32];
}

function startGripDrag(kind, e) {
  if (e.button !== 0) return;
  const g = GRIPS[kind];
  const target = kind === 'list' ? document.querySelector('#side')?.parentElement : document.querySelector(INFO_OPEN);
  if (!target) return;
  e.preventDefault();
  const rect = target.getBoundingClientRect();
  const start = g.axis === 'x' ? rect.width : rect.height;
  const origin = g.axis === 'x' ? e.clientX : e.clientY;
  // the list grows to the right, the side panel to the left, the centered popup on both sides
  const center = settings.infoLayout === 'center';
  const factor = kind === 'list' ? 1 : center ? 2 : -1;
  const [lo, hi] = gripBounds(kind);
  const root = document.documentElement;
  const host = gripHosts[kind];
  let size = start;

  // the size rules only exist once the setting is non-zero, so seed it with the current size
  if (kind !== 'infoH' && !settings[g.key]) {
    settings = { ...settings, [g.key]: Math.round(kind === 'list' ? Math.max(start, listMin(settings)) : start) };
    applyStyles();
  }
  // the list snaps to avatars only below avatarSnap(), and back out above it, like Telegram
  let avatars = kind === 'list' && settings.listAvatarsOnly;
  root.style.setProperty(g.prop, `${Math.round(start)}px`);
  root.style.setProperty('--wr-resize-cursor', g.axis === 'x' ? 'col-resize' : 'row-resize');
  root.setAttribute('data-wr-resizing', '');
  host.setAttribute('data-drag', '');
  host.setPointerCapture(e.pointerId);

  const move = (ev) => {
    size = clamp(start + ((g.axis === 'x' ? ev.clientX : ev.clientY) - origin) * factor, lo, hi);
    if (kind === 'list') {
      avatars = size < avatarSnap(settings);
      root.toggleAttribute('data-wr-avatars', avatars);
      size = avatars ? size : Math.max(size, listMin(settings));
    }
    root.style.setProperty(g.prop, `${Math.round(size)}px`);
  };
  const end = () => {
    host.removeEventListener('pointermove', move);
    host.removeEventListener('pointerup', end);
    host.removeEventListener('pointercancel', end);
    host.removeAttribute('data-drag');
    root.removeAttribute('data-wr-resizing');
    const value = kind === 'infoH' ? clamp(Math.round((size / window.innerHeight) * 100), 40, 100) : Math.round(size / 10) * 10;
    if (kind === 'list' && avatars) setPanelSetting('listAvatarsOnly', true);
    else {
      if (kind === 'list' && settings.listAvatarsOnly) setPanelSetting('listAvatarsOnly', false);
      setPanelSetting(g.key, value);
    }
    root.style.removeProperty(g.prop);
  };
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerup', end);
  host.addEventListener('pointercancel', end);
}

// saves a setting changed outside the panel and mirrors it into the panel's slider, if open
function setPanelSetting(key, value) {
  settings = { ...settings, [key]: value };
  save(settings);
  applyStyles();
  const input = panelRoot?.querySelector(`#f-${key}`);
  if (!input) return;
  if (input.type === 'checkbox') input.checked = !!value;
  else input.value = value;
  panelRoot.refresh();
  const f = FIELDS.find((x) => x.key === key);
  const val = panelRoot.querySelector(`[data-for="${key}"]`);
  if (val) val.textContent = fmtValue(f, value);
  if (input.type === 'range') paintRange(input);
}

function ensureGrip(kind) {
  if (gripHosts[kind]) return gripHosts[kind];
  const host = document.createElement('div');
  host.id = GRIPS[kind].id;
  host.attachShadow({ mode: 'open' }).innerHTML = `<style>
:host { display: block; touch-action: none; }
.bar { position: absolute; inset: ${GRIPS[kind].axis === 'x' ? '0 2px' : '2px 0'}; border-radius: 2px; background: transparent;
transition: background .15s .1s; }
:host(:hover) .bar, :host([data-drag]) .bar { background: var(--WDS-accent, #21c063); }
</style><div class="bar"></div>`;
  host.title = 'Drag to resize, double-click to reset';
  host.addEventListener('pointerdown', (e) => startGripDrag(kind, e));
  host.addEventListener('dblclick', () => {
    if (kind === 'list' && settings.listAvatarsOnly) setPanelSetting('listAvatarsOnly', false);
    setPanelSetting(GRIPS[kind].key, DEFAULTS[GRIPS[kind].key]);
  });
  gripHosts[kind] = host;
  return host;
}

// Like the archive icon, the grips must come after <body> in tree order for anchoring to work.
function syncGrips() {
  const root = document.documentElement;
  // while the list edge is dragged, the grip owns this attribute
  if (!root.hasAttribute('data-wr-resizing')) root.toggleAttribute('data-wr-avatars', !!settings.listAvatarsOnly);
  if (!settings.resizeGrips || !document.body) return;
  for (const kind of Object.keys(GRIPS)) {
    const host = ensureGrip(kind);
    if (host.parentNode !== document.body) document.body.append(host);
  }
}
setInterval(syncGrips, 1500);

// Centered info popup: a click outside closes it, like any modal, and does not reach the chat behind.
let swallowClick = false;
document.addEventListener(
  'pointerdown',
  (e) => {
    if (settings.infoLayout !== 'center' || e.button !== 0) return;
    const info = document.querySelector(INFO_OPEN);
    const t = e.target;
    if (!info || !(t instanceof Element) || info.contains(t)) return;
    if (t.closest(`${OVERLAYS}, [data-wr-strip-bar], [role="menu"], [role="application"], #wa-refined-panel, [id^="wr-grip"]`)) return;
    const buttons = [...info.querySelectorAll('header button, header [role="button"]')].reverse();
    const byIcon = (re) => buttons.find((b) => re.test(b.querySelector('svg title')?.textContent ?? ''));
    const close = byIcon(/close/) ?? byIcon(/back/);
    if (!close) return;
    e.preventDefault();
    e.stopPropagation();
    close.click(); // before arming the swallow, which would eat this synthetic click too
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 600);
  },
  true,
);
for (const type of ['mousedown', 'mouseup', 'click']) {
  document.addEventListener(
    type,
    (e) => {
      if (!swallowClick) return;
      e.preventDefault();
      e.stopPropagation();
      if (type === 'click') swallowClick = false;
    },
    true,
  );
}

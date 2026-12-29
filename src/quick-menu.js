/* ───────────────────────── quick menu ───────────────────────── */

const PLUS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>';
let quickHost = null;

// only shown on the chat list, which is the one place this header (and its title) exists
const chatListTitle = () => document.querySelector(`${TITLE_HDR} [data-testid="drawer-title-body"]`);
const panelVisible = () => panelRoot?.querySelector('.panel')?.hidden === false;

function ensureQuickHost() {
  if (quickHost) return quickHost;
  quickHost = document.createElement('div');
  quickHost.id = 'wr-quickmenu';
  quickHost.hidden = true;
  const root = quickHost.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
button { all: unset; cursor: pointer; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%;
color: var(--WDS-content-deemphasized, rgba(230,233,235,.6)); transition: background .15s, color .15s; }
button:hover, button:focus-visible, button[aria-expanded="true"] {
background: var(--WDS-surface-highlight, rgba(255,255,255,.06)); color: var(--WDS-content-default, #e6e9eb); }
svg { width: 20px; height: 20px; fill: currentColor; transition: transform .2s cubic-bezier(0.16, 1, 0.3, 1); }
button[aria-expanded="true"] svg { transform: rotate(45deg); }
</style><button type="button" aria-haspopup="dialog" aria-expanded="false" title="WhatsApp Refined (Alt+Shift+W)" aria-label="WhatsApp Refined">${PLUS_SVG}</button>`;
  root.querySelector('button').addEventListener('click', () => {
    togglePanel();
    syncQuickMenu();
  });
  return quickHost;
}

function syncQuickMenu() {
  if (!settings.titleMenuButton) {
    if (quickHost) quickHost.hidden = true;
    return;
  }
  // after <body> in tree order, like the archive icon, or the anchor is ignored
  if (!document.body) return;
  const host = ensureQuickHost();
  if (host.parentNode !== document.body) document.body.append(host);
  host.hidden = !chatListTitle();
  const btn = host.shadowRoot.querySelector('button');
  btn.title = `WhatsApp Refined (${keyLabel('panel')})`;
  const open = String(panelVisible());
  if (btn.ariaExpanded !== open) btn.ariaExpanded = open;
}
setInterval(syncQuickMenu, 1500);
// the panel also closes from its own buttons, Escape and Alt+Shift+W
document.addEventListener('click', () => setTimeout(syncQuickMenu, 50), true);
document.addEventListener('keydown', (e) => (e.key === 'Escape' || e.altKey || e.ctrlKey) && setTimeout(syncQuickMenu, 50), true);

document.addEventListener(
  'transitionrun',
  (e) => {
    if (!settings.holdLayoutAnimations || !LAYOUT_PROP.test(e.propertyName)) return;
    if (e.target.closest?.('#main [role="row"]')) return;
    for (const anim of e.target.getAnimations()) {
      if (anim instanceof CSSTransition && anim.transitionProperty === e.propertyName) {
        anim.finish();
        stats.snapped++;
      }
    }
  },
  true,
);

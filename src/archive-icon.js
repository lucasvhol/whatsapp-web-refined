/* ───────────────────────── archive icon ───────────────────────── */

const ARCHIVE_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 5.2 19.1 3.6A1.5 1.5 0 0 0 18 3H6c-.5 0-.9.2-1.2.6L3.5 5.2A2 2 0 0 0 3 6.5V19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.5c0-.5-.2-.9-.5-1.3ZM12 17.5 6.5 12H10v-2h4v2h3.5L12 17.5ZM5.1 5l.8-1h12.2l.8 1H5.1Z"/></svg>';
let archiveHost = null;

const nativeArchive = () => document.querySelector('#pane-side > [data-testid="chatlist-panel-archived-button"]');

function openArchive() {
  const btn = nativeArchive();
  if (!btn) return false;
  btn.click();
  if (archiveHost) archiveHost.hidden = true;
  return true;
}

function ensureArchiveHost() {
  if (archiveHost) return archiveHost;
  archiveHost = document.createElement('div');
  archiveHost.id = 'wr-archive';
  archiveHost.hidden = true;
  const root = archiveHost.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
button { all: unset; cursor: pointer; display: flex; align-items: center; gap: 4px; height: 32px; padding: 0 8px;
border-radius: 16px; color: var(--WDS-content-deemphasized, rgba(230,233,235,.6));
font: 600 11px/1 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; transition: background .15s, color .15s; }
button:hover, button:focus-visible { background: var(--WDS-surface-highlight, rgba(255,255,255,.06)); color: var(--WDS-content-default, #e6e9eb); }
svg { width: 20px; height: 20px; fill: currentColor; }
.n:empty { display: none; }
:host([data-place="side"]) button { position: relative; width: 40px; height: 40px; padding: 0; justify-content: center; border-radius: 50%; }
:host([data-place="side"]) svg { width: 22px; height: 22px; }
:host([data-place="side"]) .n { position: absolute; top: 2px; right: 0; min-width: 14px; height: 14px; padding: 0 3px; box-sizing: border-box;
border-radius: 7px; font-size: 10px; line-height: 14px; text-align: center;
background: var(--WDS-surface-elevated-emphasized, #242626); color: var(--WDS-content-deemphasized, rgba(230,233,235,.6)); }
:host([data-place="title"]) button { height: 40px; border-radius: 20px; }
</style><button type="button">${ARCHIVE_SVG}<span class="n"></span></button>`;
  const btn = root.querySelector('button');
  btn.addEventListener('click', openArchive);
  return archiveHost;
}

// Count and presence refresh: three lookups every 1.5s, nothing observed.
function syncArchive() {
  const mode = effectiveArchiveMode(settings);
  if (!ICON_PLACES.has(mode)) {
    if (archiveHost) archiveHost.hidden = true;
    return;
  }
  // Must live after <body> in tree order: an anchor that comes later in the document
  // than the positioned element is ignored, and the icon would fall back to 0,0.
  if (!document.body) return;
  const host = ensureArchiveHost();
  if (host.parentNode !== document.body) document.body.append(host);
  host.dataset.place = mode;
  const btn = nativeArchive();
  const row = document.querySelector('[data-testid="chat_list_filters_row"]');
  host.hidden = !btn || !row;
  if (!btn) return;
  const count = btn.querySelector(':scope > div > div:nth-child(3)')?.textContent.trim() ?? '';
  const n = host.shadowRoot.querySelector('.n');
  if (n.textContent !== count) n.textContent = count;
  const label = btn.querySelector(':scope > div > div:nth-child(2)')?.textContent.trim() || 'Archived';
  host.shadowRoot.querySelector('button').title = `${label} (${keyLabel('archive')})`;
}
setInterval(syncArchive, 1500);
document.addEventListener('click', () => setTimeout(syncArchive, 400), true);

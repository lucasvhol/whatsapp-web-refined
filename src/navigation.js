/* ───────────────────────── sections: tagging, shortcuts, dock ───────────────────────── */

// Identify each sidebar button by what it shows: icon name for most, and for the two
// picture buttons, which section they sit in (Meta AI in the primary one, your profile
// photo in the footer). Tags go on the wrapper so hiding also removes badges.
const NAV_ICONS = {
  'wds-ic-chat-filled': 'chats',
  'wds-ic-chat': 'chats',
  'ic-call': 'calls',
  'wds-ic-status': 'status',
  'wds-ic-channels': 'channels',
  'wds-ic-communities': 'communities',
};
const NAV_ORDER = ['chats', 'calls', 'status', 'channels', 'communities', 'media', 'profile'];

function classifyNav(btn) {
  const icon = btn.querySelector('svg title')?.textContent;
  if (icon && NAV_ICONS[icon]) return NAV_ICONS[icon];
  const footer = btn.closest('[data-testid="navbar-footer-section"]');
  const picture = !!btn.querySelector('img') && !btn.querySelector('svg');
  // the profile is the footer's last button; its photo can be a placeholder svg while it loads
  if (footer) return [...footer.querySelectorAll('[data-navbar-item]')].at(-1) === btn ? 'profile' : 'media';
  if (picture || /meta\s*ai/i.test(btn.getAttribute('aria-label') ?? '')) return 'metaai';
  return null;
}

function tagNav() {
  const map = {};
  for (const btn of document.querySelectorAll('[data-navbar-item]')) {
    const key = classifyNav(btn);
    if (!key) continue;
    map[key] = btn;
    const wrap = btn.parentElement;
    if (wrap && wrap.getAttribute('data-wr-nav') !== key) wrap.setAttribute('data-wr-nav', key);
  }
  return map;
}

// tag as soon as the navbar exists, so hidden sections never flash at startup
(function waitForNav(tries = 0) {
  if (Object.keys(tagNav()).length || tries > 240) return;
  setTimeout(() => waitForNav(tries + 1), 250);
})();
// WhatsApp adds buttons late (Calls) and swaps the profile placeholder for the photo, so keep tags current
setInterval(tagNav, 2000);

function clickNav(n) {
  const btn = tagNav()[NAV_ORDER[n]];
  btn?.click();
  return !!btn;
}

/* dock: replaces the hidden left bar with the sections you pick, bottom-left */
let dockHost = null;
let dockKey = '';
const DOCK_ITEMS = [
  ['chats', 'dockChats'],
  ['calls', 'dockCalls'],
  ['status', 'dockStatus'],
  ['media', 'dockMedia'],
  ['profile', 'dockProfile'],
];

function ensureDock() {
  if (dockHost) return dockHost;
  dockHost = document.createElement('div');
  dockHost.id = 'wr-dock';
  dockHost.hidden = true;
  const root = dockHost.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
.dock { display: flex; gap: 2px; padding: 4px; border-radius: 16px;
background: var(--WDS-surface-elevated-emphasized, #242626);
border: 1px solid var(--WDS-lines-outline-deemphasized, rgba(255,255,255,.08));
box-shadow: 0 10px 28px -6px rgba(0,0,0,.55); }
button { all: unset; position: relative; width: 36px; height: 36px; border-radius: 12px; cursor: pointer;
display: grid; place-items: center; color: var(--WDS-content-deemphasized, rgba(230,233,235,.6));
transition: background .15s, color .15s; }
button:hover, button:focus-visible { background: var(--WDS-surface-highlight, rgba(255,255,255,.06)); color: var(--WDS-content-default, #e6e9eb); }
button[aria-current="true"] { color: var(--WDS-content-default, #e6e9eb); background: var(--WDS-surface-highlight, rgba(255,255,255,.06)); }
svg { width: 22px; height: 22px; }
img { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; }
.dot { position: absolute; top: 5px; right: 5px; width: 8px; height: 8px; border-radius: 50%; background: var(--WDS-accent, #21c063);
box-shadow: 0 0 0 2px var(--WDS-surface-elevated-emphasized, #242626); display: none; }
button.unread .dot { display: block; }
</style><div class="dock" role="toolbar"></div>`;
  root.querySelector('.dock').addEventListener('click', (e) => {
    const key = e.target.closest?.('button')?.dataset.key;
    if (key) tagNav()[key]?.click();
    setTimeout(syncDock, 150);
  });
  return dockHost;
}

function syncDock() {
  const on = settings.navMode === 'hidden' && settings.navDock;
  if (!on) {
    if (dockHost) dockHost.hidden = true;
    return;
  }
  if (!document.body) return;
  const nav = tagNav();
  const host = ensureDock();
  if (host.parentNode !== document.body) document.body.append(host);
  const keys = DOCK_ITEMS.filter(([key, opt]) => settings[opt] && nav[key]).map(([key]) => key);
  host.hidden = keys.length === 0;
  const bar = host.shadowRoot.querySelector('.dock');

  // rebuild only when the set of buttons changes; icons are copied from WA's own buttons
  if (keys.join() !== dockKey) {
    dockKey = keys.join();
    bar.replaceChildren(
      ...keys.map((key) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.key = key;
        b.title = nav[key].getAttribute('aria-label') ?? key;
        const art = nav[key].querySelector('svg, img');
        if (art) b.append(art.cloneNode(true));
        const dot = document.createElement('span');
        dot.className = 'dot';
        b.append(dot);
        return b;
      }),
    );
  }
  for (const b of bar.children) {
    const native = nav[b.dataset.key];
    b.setAttribute('aria-current', String(native?.getAttribute('data-navbar-item-selected') === 'true'));
    // WA renders unread counts and status dots as the button's next sibling
    b.classList.toggle('unread', !!native?.nextElementSibling);
    if (b.dataset.key === 'profile') {
      const src = native?.querySelector('img')?.src;
      const img = b.querySelector('img');
      if (src && img && img.src !== src) img.src = src;
    }
  }
}
setInterval(syncDock, 1500);

// Avatar URLs for the one-sided layout: yours from the profile button, the other
// person's from the conversation header. In groups WA draws its own sender avatars;
// when any are present, ours are skipped for received messages (data-wr-native-avatars).
function syncConversationAvatars() {
  if (settings.chatLayout !== 'onesided' || !settings.chatAvatars) return;
  const main = document.querySelector('#main');
  if (!main) return;
  const me = tagNav().profile?.querySelector('img')?.src;
  const peer = main.querySelector('[data-testid="conversation-header-avatar"] img, header img')?.src;
  const set = (name, url) => {
    const v = url ? `url("${url.replace(/"/g, '%22')}")` : 'none';
    if (main.style.getPropertyValue(name) !== v) main.style.setProperty(name, v);
  };
  set('--wr-avatar-me', me);
  set('--wr-avatar-peer', peer);
  const native = !!main.querySelector('[role="row"] img:not([data-testid="msg-container"] img)');
  main.toggleAttribute('data-wr-native-avatars', native);
}
setInterval(syncConversationAvatars, 1500);
document.addEventListener('click', () => setTimeout(syncConversationAvatars, 500), true);
document.addEventListener('click', () => setTimeout(syncDock, 400), true);

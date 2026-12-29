/* ───────────────────────── page state ───────────────────────── */

// Writes only on change, so an idle sync never invalidates style.
const setAttr = (el, name, value) => {
  if (!el) return;
  if (value === null || value === false) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  } else if (el.getAttribute(name) !== String(value)) el.setAttribute(name, value);
};
// Moves a marker attribute to `el`, clearing the element that held it before.
const marked = {};
const mark = (name, el) => {
  if (marked[name] !== el) setAttr(marked[name], name, null);
  marked[name] = el;
  setAttr(el, name, el ? '' : null);
};

const MSG = '[data-testid="msg-container"]';
function tagMessage(c) {
  // only sent messages have a labelled status tick inside msg-meta
  setAttr(c, 'data-wr-dir', c.querySelector('[data-testid="msg-meta"] [aria-label]') ? 'out' : 'in');
  // the tail is a direct child, on the first bubble of a group only
  let tail = null;
  for (const el of c.children) {
    if (el.dataset.testid === 'tail-in') tail = 'in';
    else if (el.dataset.testid === 'tail-out') tail = 'out';
  }
  setAttr(c, 'data-wr-tail', tail);
  setAttr(c, 'data-wr-media', c.querySelector('img, video, canvas') ? '' : null);
  const row = c.closest('[role="row"]');
  if (row) setAttr(row, 'data-wr-group', row.querySelector('[data-testid="tail-in"], [data-testid="tail-out"]') ? '' : null);
}
function tagAllMessages() {
  document.querySelectorAll(`#main ${MSG}`).forEach(tagMessage);
}

function tagHub(hub) {
  mark('data-wr-hub-wrap', hub?.parentElement ?? null);
  if (!hub) return;
  setAttr(hub, 'data-wr-hub-tab', hub.querySelector('[data-testid="tab-media"][aria-selected="true"]') ? 'media' : 'other');
  const bar = hub.querySelector('[data-testid="popup-contents"] > div:first-child');
  for (const el of bar?.children ?? []) setAttr(el, 'data-wr-hub-tabs', el.querySelector('[role="tablist"]') ? '' : null);
  // rows start with a date header or directly with tiles; the list reuses rows, so both ways are set
  for (const row of hub.querySelectorAll('[role="grid"] > [role="listitem"]')) {
    const head = row.firstElementChild;
    setAttr(head, 'data-wr-hub-head', head?.tagName === 'DIV' && !head.querySelector('[role="gridcell"]') ? '' : null);
  }
}

function syncPage() {
  const q = (sel) => document.querySelector(sel);
  const side = document.getElementById('side');
  const primary = q('[data-testid="navbar-primary-section"]');
  const menu = q('[role="menu"]');
  const hub = q('[data-testid="media-hub-modal"]');
  const info = q('[data-testid="drawer-right"]');
  const infoOpen = !!info?.querySelector(':scope > span > *');

  mark('data-wr-list', side?.parentElement ?? null);
  mark('data-wr-navbar', primary?.closest('header') ?? null);
  mark('data-wr-menu-layer', menu?.closest('[role="application"]') ?? null);
  // the left bar reuses the list header's testid, so the list header is the one without it inside
  mark('data-wr-listhdr', [...document.querySelectorAll('header[data-testid="chatlist-header"]')].find((h) => !primary || !h.contains(primary)) ?? null);
  setAttr(info, 'data-wr-open', infoOpen ? '' : null);
  for (const chip of document.querySelectorAll('[data-testid="chat_list_filters_row"] span > button[id]')) {
    setAttr(chip.parentElement, 'data-wr-chip', chip.id);
  }
  if (settings.listHidePreviews && settings.listAutoCompact) {
    for (const t of document.querySelectorAll('#pane-side [data-testid="cell-frame-title"]')) setAttr(t.parentElement, 'data-wr-titlecell', '');
  }
  tagHub(hub);

  const on = {
    list: side,
    chat: document.getElementById('main'),
    menu,
    hub,
    info: infoOpen,
    dialog: q('[role="dialog"]'),
    viewer: q('[data-testid="media-viewer-modal"]'),
    video: q('[data-testid="media-viewer-modal"] video'),
    drawer: q('[data-testid="drawer-left"] header'),
    // Chats' unread badge is rendered as its button's next sibling
    unread: q('[data-wr-nav="chats"] > [data-navbar-item] + *'),
  };
  setAttr(document.documentElement, 'data-wr-ui', Object.keys(on).filter((k) => on[k]).join(' '));
  syncChat();
  syncScheme();
}

// One observer for the whole page. Its callback runs once per batch of DOM changes, before paint.
// Only messages touched by a batch are tagged again.
function onPageMutations(muts) {
  const touched = new Set();
  for (const m of muts) {
    if (!(m.target instanceof Element) || !m.target.closest('#main')) {
      // a chat can also arrive as one subtree added outside #main
      for (const n of m.addedNodes) if (n.nodeType === 1) for (const c of n.querySelectorAll(`#main ${MSG}`)) touched.add(c);
      continue;
    }
    const own = m.target.closest(MSG);
    if (own) touched.add(own);
    for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches(MSG)) touched.add(n);
      for (const c of n.querySelectorAll(MSG)) touched.add(c);
    }
  }
  for (const c of touched) if (c.isConnected) tagMessage(c);
  syncPage();
}
new MutationObserver(onPageMutations).observe(document, { childList: true, subtree: true });
// backstop for changes that are attribute-only, like a gallery tab being selected
setInterval(() => {
  if (document.hidden) return;
  tagAllMessages();
  syncPage();
}, 2000);

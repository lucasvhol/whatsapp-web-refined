/* ───────────────────────── interface motion and quality of life ───────────────────────── */

// Animations use the independent `translate`/`scale` properties: WhatsApp positions list rows with
// `transform`, and these compose with it instead of overriding it.
const REVEAL = [{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }];

function cascade(els, limit = 14) {
  const vh = innerHeight;
  const vis = els
    .filter((el) => el.isConnected)
    .map((el) => [el, el.getBoundingClientRect()])
    .filter(([, r]) => r.height > 0 && r.bottom > 0 && r.top < vh)
    .sort((a, b) => a[1].top - b[1].top)
    .slice(0, limit);
  vis.forEach(([el], i) => animate(el, REVEAL, { duration: 240, delay: i * 18, easing: ENTER_EASING, fill: 'backwards' }));
}

const ROWS = '[role="row"], [role="listitem"]';
// While the user types into a search box, collect the result rows WhatsApp adds and cascade only those,
// so rows that survive a keystroke stay still. The observer lives only for a moment after each input.
let armObs = null;
let armRows = [];
let armTimer = 0;
let armFlush = 0;
function armReveal(container) {
  if (!settings.listReveal || !container) return;
  if (!armObs || armObs.target !== container) {
    armObs?.disconnect();
    armObs = new MutationObserver((muts) => {
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.matches(ROWS)) armRows.push(n);
          else armRows.push(...n.querySelectorAll(ROWS));
        }
      }
      clearTimeout(armFlush);
      armFlush = setTimeout(() => {
        const rows = armRows.filter((r) => !r.parentElement?.closest(ROWS));
        armRows = [];
        cascade(rows);
      }, 40);
    });
    armObs.target = container;
    armObs.observe(container, { childList: true, subtree: true });
  }
  clearTimeout(armTimer);
  armTimer = setTimeout(() => {
    armObs?.disconnect();
    armObs = null;
  }, 900);
}

document.addEventListener(
  'input',
  (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.closest('#main footer')) return;
    armReveal(t.closest('[data-testid="drawer-right"]') ?? t.closest('#side'));
  },
  true,
);

// filter chips re-use the row nodes, so cascade whatever is on screen once the list has switched
document.addEventListener(
  'click',
  (e) => {
    if (!settings.listReveal) return;
    if (!e.target.closest?.('[data-testid="chat_list_filters_row"] button')) return;
    setTimeout(() => cascade([...document.querySelectorAll('#pane-side [role="row"]')]), 60);
  },
  true,
);

// Photos: WhatsApp fades the full image in over the blurred preview; add a sharpening pass.
// Images that load in the first second of a chat are cached ones being painted, not downloads.
document.addEventListener(
  'load',
  (e) => {
    const img = e.target;
    if (!settings.mediaReveal || img.tagName !== 'IMG') return;
    const box = img.closest('#main [data-testid="media-url-provider"], #main [data-testid="sticker-container"]');
    if (!box) return;
    const now = performance.now();
    if (now - panelOpenedAt < 1000) return;
    // one download swaps the image a few times (preview, then full size); sharpen once per photo
    const cell = box.closest('[data-testid="media-album-grid-cell"], [data-testid="msg-container"]') ?? box;
    if (now - (cell.__wrRevealAt ?? -1e9) < 2000) return;
    cell.__wrRevealAt = now;
    animate(img, [{ filter: 'blur(12px) saturate(.7)', scale: '1.04' }, { filter: 'none', scale: '1' }], {
      duration: 460,
      easing: ENTER_EASING,
    });
  },
  true,
);
// the download spinner mounts with its spin animation; pop it in instead of appearing at full size
document.addEventListener(
  'animationstart',
  (e) => {
    if (!settings.mediaReveal) return;
    const sp = e.target;
    if (sp.dataset?.testid !== 'loading-spinner' || !sp.closest('#main')) return;
    if (sp.__wrPopped) return;
    sp.__wrPopped = true;
    animate(
      sp.closest('[data-testid="media-state-pending"]') ?? sp,
      [{ opacity: 0, scale: '.6' }, { opacity: 1, scale: '1' }],
      { duration: 220, easing: ENTER_EASING },
    );
  },
  true,
);

function revealQuoted() {
  if (!settings.composerReveal) return;
  let tries = 0;
  (function look() {
    const q = document.querySelector('#main footer [data-testid="quoted-message"]');
    if (q && !q.__wrShown) {
      q.__wrShown = true;
      // the preview sits in a wrapper that grows the composer; animate the wrapper so it all rises together
      const box = q.closest('footer > * > *') ?? q;
      animate(box, [{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], {
        duration: 220,
        easing: ENTER_EASING,
      });
    } else if (!q && tries++ < 10) requestAnimationFrame(look);
  })();
}

const menuIcon = (name) =>
  [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].find((i) => i.querySelector('svg title')?.textContent === name);

// Telegram-style reply: open the message menu out of sight and press "Reply" for the user
async function replyTo(row) {
  const btn = row.querySelector('[data-testid="icon-down-context"]');
  if (!btn) return false;
  const html = document.documentElement;
  html.setAttribute('data-wr-quiet', '');
  try {
    btn.click();
    for (let i = 0; i < 20; i++) {
      const item = menuIcon('ic-reply');
      if (item) {
        item.click();
        revealQuoted();
        return true;
      }
      await new Promise((r) => setTimeout(r, 16));
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
    return false;
  } finally {
    setTimeout(() => html.removeAttribute('data-wr-quiet'), 60);
  }
}

document.addEventListener(
  'dblclick',
  (e) => {
    if (!settings.dblClickReply) return;
    const t = e.target;
    const row = t.closest?.('#main [role="row"]');
    if (!row || !row.querySelector('[data-testid="msg-container"]')) return;
    if (t.closest('a, button, [role="button"], img, video, canvas, input, [contenteditable="true"]')) return;
    getSelection()?.removeAllRanges();
    replyTo(row);
  },
  true,
);
// a menu "Reply" click also brings the preview in smoothly
document.addEventListener(
  'click',
  (e) => {
    if (e.isTrusted && e.target.closest?.('[role="menuitem"]')?.querySelector('svg title')?.textContent === 'ic-reply') revealQuoted();
  },
  true,
);

// Alt+Up/Down: previous/next chat in the list, in the order shown. `tries` bounds the wait for a row
// that is not rendered yet, and a newer key press cancels an older wait.
let switchSeq = 0;
function switchChat(dir, tries = 10, seq = ++switchSeq) {
  if (seq !== switchSeq) return false;
  const pane = document.getElementById('pane-side');
  if (!pane) return false;
  const rows = [...pane.querySelectorAll('[role="row"]')]
    .map((r) => [r, r.getBoundingClientRect().top])
    .sort((a, b) => a[1] - b[1])
    .map(([r]) => r);
  if (!rows.length) return false;
  const cur = rows.findIndex((r) => r.querySelector('[aria-selected="true"]'));
  const target = cur < 0 ? rows[0] : rows[cur + dir];
  if (!target) {
    // the next row is not rendered yet: scroll one row and try again
    const before = pane.scrollTop;
    pane.scrollBy({ top: dir * 76 });
    // a pane that no longer scrolls is at the first or last chat
    if (tries > 0 && pane.scrollTop !== before) {
      requestAnimationFrame(() => requestAnimationFrame(() => switchChat(dir, tries - 1, seq)));
    }
    return true;
  }
  const hit = target.querySelector('[tabindex="-1"]');
  if (!hit) return false;
  target.scrollIntoView({ block: 'nearest' });
  // opening by keyboard leaves WhatsApp's keyboard cursor ring on the row; hide it until real keyboard
  // navigation (Tab) or a click brings it back
  document.documentElement.setAttribute('data-wr-kbswitch', '');
  hit.focus();
  hit.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
  setTimeout(() => document.querySelector('#main footer [contenteditable="true"]')?.focus(), 250);
  return true;
}

const clearKbSwitch = (e) => {
  if (e.type === 'pointerdown' || e.key === 'Tab') document.documentElement.removeAttribute('data-wr-kbswitch');
};
document.addEventListener('pointerdown', clearKbSwitch, true);
document.addEventListener('keydown', clearKbSwitch, true);

function focusChatSearch() {
  const box = document.querySelector('#side input[type="text"], #side [contenteditable="true"][role="textbox"]');
  if (!box) return false;
  box.focus();
  box.select?.();
  return true;
}

function openMessageSearch() {
  const btn = [...document.querySelectorAll('#main header button, #main header [role="button"]')].find(
    (b) => b.querySelector('svg title')?.textContent === 'ic-search',
  );
  btn?.click();
  return !!btn;
}

// full date on hover of a message's time, from WhatsApp's own "[12:55, 18/12/2026] Name:" prefix
const DATE_ORDER = (() => {
  try {
    return new Intl.DateTimeFormat(document.documentElement.lang || navigator.language)
      .formatToParts(new Date(2000, 10, 22))
      .filter((p) => ['day', 'month', 'year'].includes(p.type))
      .map((p) => p.type);
  } catch {
    return ['day', 'month', 'year'];
  }
})();
function fullDate(pre) {
  const m = /^\[([^,\]]+),\s*([^\]]+)\]/.exec(pre ?? '');
  if (!m) return '';
  const nums = m[2].split(/\D+/).filter(Boolean).map(Number);
  const [hh, mm] = m[1].split(/\D+/).map(Number);
  if (nums.length !== 3 || !Number.isFinite(hh)) return `${m[2]} ${m[1]}`;
  const parts = Object.fromEntries(DATE_ORDER.map((k, i) => [k, nums[i]]));
  if (parts.year < 100) parts.year += 2000;
  let h = hh;
  if (/pm/i.test(m[1]) && h < 12) h += 12;
  if (/am/i.test(m[1]) && h === 12) h = 0;
  const d = new Date(parts.year, parts.month - 1, parts.day, h, mm || 0);
  if (Number.isNaN(+d)) return `${m[2]} ${m[1]}`;
  return new Intl.DateTimeFormat(document.documentElement.lang || navigator.language, { dateStyle: 'full', timeStyle: 'short' }).format(d);
}
document.addEventListener(
  'mouseover',
  (e) => {
    if (!settings.fullDateTooltip) return;
    const meta = e.target.closest?.('#main [data-testid="msg-meta"]');
    if (!meta || meta.title) return;
    const pre = meta.closest('[role="row"]')?.querySelector('[data-pre-plain-text]')?.getAttribute('data-pre-plain-text');
    const text = fullDate(pre);
    if (text) meta.title = text;
  },
  true,
);

/* ───────────────────────── speed menus, voice notes, message motion ───────────────────────── */


// One popover for every speed picker (voice notes and videos), Telegram style.
let speedHost = null;
let speedClose = null;
function openSpeedMenu(anchor, current, onPick) {
  speedClose?.();
  if (!speedHost) {
    speedHost = document.createElement('div');
    speedHost.id = 'wr-speed';
    speedHost.attachShadow({ mode: 'open' }).innerHTML = `<style>
.menu { position: fixed; z-index: 2147483646; min-width: 96px; padding: 4px; border-radius: 12px;
background: var(--WDS-surface-elevated-emphasized, #242626); color: var(--WDS-content-default, #e6e9eb);
border: 1px solid var(--WDS-lines-outline-deemphasized, rgba(255,255,255,.08));
box-shadow: 0 16px 36px -8px rgba(0,0,0,.6); font: 500 13px/1 "Segoe UI Variable Text", system-ui, sans-serif;
transform-origin: var(--origin, bottom center); animation: in .18s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes in { from { opacity: 0; transform: scale(.94) translateY(4px); } }
button { all: unset; display: flex; justify-content: space-between; gap: 16px; width: 100%; box-sizing: border-box;
padding: 8px 10px; border-radius: 8px; cursor: pointer; font-variant-numeric: tabular-nums; }
button:hover, button:focus-visible { background: var(--WDS-surface-highlight, rgba(255,255,255,.07)); }
button[aria-checked="true"] { color: var(--WDS-accent, #21c063); }
button[aria-checked="true"]::after { content: "✓"; }
</style><div class="menu" role="menu"></div>`;
  }
  if (speedHost.parentNode !== document.body) document.body.append(speedHost);
  const menu = speedHost.shadowRoot.querySelector('.menu');
  menu.replaceChildren(
    ...SPEEDS.map((r) => {
      const b = document.createElement('button');
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(Math.abs(r - current) < 0.01));
      b.textContent = fmtRate(r);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        onPick(r);
        speedClose?.();
      });
      return b;
    }),
  );
  // open above the anchor when there is room, below otherwise
  const a = anchor.getBoundingClientRect();
  menu.style.visibility = 'hidden';
  menu.style.left = '0px';
  menu.style.top = '0px';
  const h = menu.offsetHeight;
  const w = menu.offsetWidth;
  const above = a.top - h - 8 > 0;
  menu.style.left = `${Math.min(Math.max(8, a.left + a.width / 2 - w / 2), innerWidth - w - 8)}px`;
  menu.style.top = `${above ? a.top - h - 8 : a.bottom + 8}px`;
  menu.style.setProperty('--origin', above ? 'bottom center' : 'top center');
  menu.style.visibility = '';
  menu.querySelector('[aria-checked="true"]')?.focus();

  const outside = (e) => {
    if (!e.composedPath().includes(speedHost)) speedClose?.();
  };
  const key = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      speedClose?.();
    }
  };
  const close = () => {
    if (speedClose !== close) return;
    menu.replaceChildren();
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', key, true);
    window.removeEventListener('scroll', close, true);
    speedClose = null;
  };
  speedClose = close;
  setTimeout(() => speedClose === close && document.addEventListener('pointerdown', outside, true));
  document.addEventListener('keydown', key, true);
  window.addEventListener('scroll', close, true);
}

/* voice notes: WA plays them through a detached <audio> and only cycles 1×, 1.5×, 2×.
   The speed button opens the menu instead, and a playbackRate hook in the page realm
   applies any rate (WA sets its preset right before play; the hook swaps in ours). */
const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
let lastVoice = null;
(function hookVoiceRate() {
  try {
    const proto = pageWin.HTMLMediaElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'playbackRate');
    if (!desc?.set || desc.set.__wr) return;
    const set = function (v) {
      if (this instanceof pageWin.HTMLAudioElement && !this.isConnected) {
        lastVoice = this;
        if (settings.voiceSpeedMenu && settings.voiceRate) v = settings.voiceRate;
      }
      return desc.set.call(this, v);
    };
    set.__wr = true;
    Object.defineProperty(proto, 'playbackRate', { ...desc, set });
  } catch {
    /* page realm not reachable: the menu still drives WA's own presets */
  }
})();

let voicePassThrough = false;
document.addEventListener(
  'click',
  (e) => {
    const btn = e.target.closest?.('[data-testid="ptt-playback-speed-btn"]');
    if (!btn || voicePassThrough || !settings.voiceSpeedMenu) return;
    e.preventDefault();
    e.stopPropagation();
    const current = settings.voiceRate || parseFloat(btn.textContent.replace(',', '.')) || 1;
    openSpeedMenu(btn, current, (rate) => pickVoiceRate(btn, rate));
  },
  true,
);

function pickVoiceRate(btn, rate) {
  settings = { ...settings, voiceRate: rate };
  save(settings);
  applyStyles();
  // keep WA's own setting on the closest preset, so its state matches if the hook is unavailable
  const target = WA_VOICE_PRESETS.reduce((a, b) => (Math.abs(b - rate) < Math.abs(a - rate) ? b : a));
  voicePassThrough = true;
  for (let i = 0; i < 3; i++) {
    const live = document.querySelector('[data-testid="ptt-playback-speed-btn"]') ?? btn;
    if (Math.abs(parseFloat(live.textContent.replace(',', '.')) - target) < 0.01) break;
    live.click();
  }
  voicePassThrough = false;
  if (lastVoice && !lastVoice.paused) lastVoice.playbackRate = rate;
}

/* video speed pill inside the viewer */
let vSpeedHost = null;
function ensureVideoSpeed() {
  if (!settings.videoSpeedMenu || !document.body) return;
  if (!vSpeedHost) {
    vSpeedHost = document.createElement('div');
    vSpeedHost.id = 'wr-vspeed';
    vSpeedHost.attachShadow({ mode: 'open' }).innerHTML = `<style>
button { all: unset; cursor: pointer; padding: 6px 10px; border-radius: 999px; background: rgba(0,0,0,.55); color: #fff;
font: 600 12px/1 "Segoe UI Variable Text", system-ui, sans-serif; font-variant-numeric: tabular-nums;
backdrop-filter: blur(6px); transition: background .15s; }
button:hover { background: rgba(0,0,0,.75); }
</style><button type="button" title="Playback speed"></button>`;
    vSpeedHost.shadowRoot.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      const v = viewerVideo();
      if (!v) return;
      openSpeedMenu(e.currentTarget, v.playbackRate, (r) => {
        v.defaultPlaybackRate = v.playbackRate = r;
      });
    });
  }
  if (vSpeedHost.parentNode !== document.body) document.body.append(vSpeedHost);
  const v = viewerVideo();
  if (v) vSpeedHost.shadowRoot.querySelector('button').textContent = fmtRate(v.playbackRate);
}
document.addEventListener('ratechange', (e) => e.target === viewerVideo() && ensureVideoSpeed(), true);
document.addEventListener('loadedmetadata', (e) => e.target === viewerVideo() && ensureVideoSpeed(), true);

/* message motion: new bubbles animate in; switching chats fades the conversation in */
const MSG_ANIMS = {
  fade: [{ opacity: 0 }, { opacity: 1 }],
  slide: [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
  pop: [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }],
};
let panelEl = null;
let panelObs = null;
let panelOpenedAt = 0;

function onPanelMutations(muts) {
  const frames = MSG_ANIMS[settings.msgAnim];
  if (!frames || !panelEl || performance.now() - panelOpenedAt < 1200) return;
  // only when reading the bottom; loading older history or jumping around stays still
  if (panelEl.scrollHeight - panelEl.scrollTop - panelEl.clientHeight > 400) return;
  const added = [];
  for (const m of muts) {
    for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      const row = n.matches('[role="row"]') ? n : n.querySelector('[role="row"]');
      if (row) added.push(row);
    }
  }
  if (!added.length || added.length > 3) return; // bulk inserts are history, not new messages
  const rows = panelEl.querySelectorAll('[role="row"]');
  const tail = new Set([...rows].slice(-3));
  for (const row of added) {
    if (!tail.has(row)) continue;
    const bubble = row.querySelector('[data-testid="msg-container"]') ?? row;
    const sent = !!bubble.querySelector('[data-testid="msg-meta"] [aria-label]');
    bubble.style.transformOrigin = sent && settings.chatLayout !== 'onesided' ? 'bottom right' : 'bottom left';
    animate(bubble, frames, { duration: 240, easing: ENTER_EASING });
  }
}

function watchPanel() {
  const p = document.querySelector('[data-testid="conversation-panel-messages"]');
  if (p === panelEl) return;
  panelObs?.disconnect();
  panelEl = p;
  if (!p) return;
  panelOpenedAt = performance.now();
  if (settings.chatOpenAnim) {
    animate(p, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], {
      duration: 220,
      easing: ENTER_EASING,
    });
  }
  panelObs = new MutationObserver(onPanelMutations);
  panelObs.observe(p, { childList: true, subtree: true });
}
// chat switches come from clicks and keyboard shortcuts; the interval is a backstop
document.addEventListener('click', () => requestAnimationFrame(() => setTimeout(watchPanel, 30)), true);
document.addEventListener('keyup', () => setTimeout(watchPanel, 60), true);
setInterval(watchPanel, 1000);

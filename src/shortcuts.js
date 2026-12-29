/* ───────────────────────── keyboard shortcuts and menu command ───────────────────────── */

// chips that open something instead of filtering
const NOT_FILTERS = new Set(['new-filter', 'additional-filters']);
function cycleFilter(dir) {
  const chips = [...document.querySelectorAll('[data-testid="chat_list_filters_row"] button[aria-pressed]')]
    .filter((b) => !NOT_FILTERS.has(b.id) && !settings.hiddenFilters.includes(b.id));
  if (!chips.length) return;
  const i = chips.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
  chips[(i + dir + chips.length) % chips.length].click();
}

function toggleFocusMode(force) {
  const root = document.documentElement;
  if (force === undefined && !document.getElementById('main')) return false; // nothing to focus on
  const on = root.toggleAttribute('data-wr-focus', force);
  if (force === undefined) toast(on ? `Focus mode on, ${keyLabel('focus')} to leave` : 'Focus mode off');
  return true;
}

function togglePrivacy() {
  setPanelSetting('privacyBlur', !settings.privacyBlur);
  toast(settings.privacyBlur ? 'Privacy blur on' : 'Privacy blur off');
  return true;
}

// Shortcuts that can be changed. `setting` is the switch that turns the action's keys off as a group.
// `run` returns false when there was nothing to do, and the key then goes on to WhatsApp and the browser.
const ACTIONS = [
  { id: 'panel', name: 'Open these settings', combo: 'Alt+Shift+KeyW', run: () => (togglePanel(), true) },
  { id: 'focus', name: 'Focus mode (hide the chat list)', combo: 'Alt+KeyZ', run: () => toggleFocusMode() },
  { id: 'privacy', name: 'Privacy blur', combo: 'Alt+KeyB', setting: 'privacyShortcut', run: togglePrivacy },
  { id: 'searchChats', name: 'Search chats', combo: 'Ctrl+KeyK', setting: 'searchKeys', run: () => (toggleFocusMode(false), focusChatSearch()) },
  { id: 'searchInChat', name: 'Search in the open chat', combo: 'Ctrl+KeyF', setting: 'searchKeys', run: openMessageSearch },
  { id: 'prevChat', name: 'Previous chat', combo: 'Alt+ArrowUp', setting: 'chatSwitchKeys', run: () => switchChat(-1) },
  { id: 'nextChat', name: 'Next chat', combo: 'Alt+ArrowDown', setting: 'chatSwitchKeys', run: () => switchChat(1) },
  { id: 'archive', name: 'Archived chats', combo: 'Alt+KeyA', setting: 'archiveShortcut', run: openArchive },
  { id: 'prevFilter', name: 'Previous filter', combo: 'Alt+PageUp', setting: 'filterShortcuts', run: () => (cycleFilter(-1), true) },
  { id: 'nextFilter', name: 'Next filter', combo: 'Alt+PageDown', setting: 'filterShortcuts', run: () => (cycleFilter(1), true) },
];
const comboFor = (id) => settings.shortcuts[id] ?? ACTIONS.find((a) => a.id === id).combo;
// physical keys (e.code), so shortcuts stay put on any keyboard layout; Cmd counts as Ctrl
const comboOf = (e) => [(e.ctrlKey || e.metaKey) && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.code].filter(Boolean).join('+');
const KEY_NAMES = { ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192', PageUp: 'PgUp', PageDown: 'PgDn' };
function keyLabel(id) {
  const combo = comboFor(id);
  return combo ? combo.split('+').map((k) => KEY_NAMES[k] ?? k.replace(/^(Key|Digit)/, '')).join(' + ') : 'Off';
}
// why a combo cannot be used, or null
function comboProblem(combo, id = null) {
  const parts = combo.split('+');
  const key = parts.pop();
  if (!/^\w+$/.test(key) || parts.some((m) => !['Ctrl', 'Alt', 'Shift'].includes(m))) return 'That key cannot be used.';
  if (!parts.includes('Ctrl') && !parts.includes('Alt') && !/^F\d+$/.test(key)) return 'Include Ctrl or Alt, so it does not fire while you type.';
  if (/^Ctrl\+Key[ACVXYZ]$/.test(combo)) return 'That one is needed for editing text.';
  if (/^Alt\+Digit[1-7]$/.test(combo)) return 'Alt + 1 to 7 switch sections of the left bar.';
  const taken = id && ACTIONS.find((a) => a.id !== id && comboFor(a.id) === combo);
  return taken ? `Already used by \u201c${taken.name}\u201d.` : null;
}

window.addEventListener(
  'keydown',
  (e) => {
    const swallow = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (recording) {
      swallow();
      recording.key(e);
      return;
    }
    if (viewerKey(e)) return swallow();
    const combo = comboOf(e);
    const digit = /^Alt\+Digit([1-7])$/.exec(combo);
    if (digit && settings.navShortcuts) {
      toggleFocusMode(false);
      if (clickNav(Number(digit[1]) - 1)) swallow();
      return;
    }
    const action = ACTIONS.find((a) => comboFor(a.id) === combo && (!a.setting || settings[a.setting]));
    if (action?.run()) swallow();
  },
  true,
);

if (typeof GM_registerMenuCommand === 'function') {
  GM_registerMenuCommand('Settings', () => togglePanel(true));
}

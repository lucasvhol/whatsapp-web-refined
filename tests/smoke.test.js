// Smoke test: runs the userscript the way Tampermonkey does (strict mode, at document-start, with
// GM_* functions) inside jsdom, then opens the settings panel. Catches startup crashes and
// strict-mode errors, which Tampermonkey hides from the page console.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';

const source = readFileSync(new URL('../dist/whatsapp-web-refined.user.js', import.meta.url), 'utf8');

const opened = [];
after(() => opened.forEach((w) => w.close()));

function boot(stored = null) {
  const dom = new JSDOM('<!doctype html><html lang="pt-BR"><head></head><body><div id="app"></div></body></html>', {
    url: 'https://web.whatsapp.com/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    // script errors are collected below; this only drops jsdom's noise while a window closes
    virtualConsole: new VirtualConsole(),
  });
  const w = dom.window;
  opened.push(w);
  // at document-start the body does not exist yet
  w.document.body.remove();

  const store = new Map(stored ? [['wa-refined-settings', JSON.stringify(stored)]] : []);
  const commands = [];
  const errors = [];
  w.GM_getValue = (k, d) => (store.has(k) ? store.get(k) : d);
  w.GM_setValue = (k, v) => store.set(k, v);
  w.GM_registerMenuCommand = (name, fn) => commands.push({ name, fn });
  w.unsafeWindow = w;
  w.HTMLCanvasElement.prototype.getContext = () => ({ font: '', measureText: () => ({ width: 10 }) });
  w.addEventListener('error', (e) => errors.push(e.error ?? e.message));

  w.eval(source);
  return { w, store, commands, errors };
}

test('header declares the metadata Tampermonkey needs', () => {
  const header = source.slice(0, source.indexOf('// ==/UserScript=='));
  for (const key of ['@name', '@version', '@match', '@run-at', '@updateURL', '@downloadURL', '@icon']) {
    assert.match(header, new RegExp(`// ${key}\\s+\\S`), `missing ${key}`);
  }
});

test('starts without errors and injects the stylesheet', () => {
  const { w, errors } = boot();
  assert.deepEqual(errors, []);
  const style = w.document.getElementById('wa-refined');
  assert.ok(style, 'stylesheet element exists');
  assert.match(style.textContent, /--WDS-/, 'theme tokens are written');
});

test('settings panel opens from the menu command', () => {
  const { w, commands } = boot();
  assert.ok(commands.length > 0, 'a menu command is registered');
  w.document.documentElement.append(w.document.createElement('body'));
  commands[0].fn();
  const host = w.document.getElementById('wa-refined-panel');
  assert.ok(host?.shadowRoot, 'panel host with shadow root exists');
  const panel = host.shadowRoot.querySelector('.panel');
  assert.equal(panel.hidden, false, 'panel is visible');
  assert.ok(panel.querySelectorAll('[data-key]').length > 40, 'settings are rendered');
});

test('stored settings are migrated and applied', () => {
  const { w } = boot({ archiveMode: 'icon', panelTab: 'nope', hubLayout: 'side' });
  const css = w.document.getElementById('wa-refined').textContent;
  assert.match(css, /align-items: flex-end/, 'side gallery layout is applied');
});

test('panel sizes and the centered info popup are applied from settings', () => {
  const { w, errors } = boot({ listWidth: 420, infoLayout: 'center', infoWidth: 700, infoHeight: 80 });
  assert.deepEqual(errors, []);
  const css = w.document.getElementById('wa-refined').textContent;
  assert.match(css, /:is\(div\[data-wr-list\], \[data-testid="drawer-left"\]\) \{ flex: 0 1 var\(--wr-list-w, 420px\)/, 'chat list and left drawer widths are applied');
  assert.match(css, /width: min\(var\(--wr-info-w, 700px\)/, 'popup width is applied');
  assert.match(css, /height: min\(var\(--wr-info-h, 80vh\)/, 'popup height is applied');
  assert.match(css, /#wr-grip-info-h \{ position-anchor/, 'height grip is styled in popup mode');
});

test('default panel settings leave WhatsApp sizes alone', () => {
  const { w } = boot();
  const css = w.document.getElementById('wa-refined').textContent;
  assert.doesNotMatch(css, /--wr-list-w/, 'no chat list width rule');
  assert.doesNotMatch(css, /--wr-info-w/, 'no info width rule');
});

test('avatars-only chat list and hidden previews are applied from settings', () => {
  const { w, errors } = boot({ listAvatarsOnly: true, listUnreadBadge: 'dot', listHidePreviews: true });
  assert.deepEqual(errors, []);
  const css = w.document.getElementById('wa-refined').textContent;
  assert.match(css, /html\[data-wr-avatars\]:not\(\[data-wr-ui~="drawer"\]\) :is\(div\[data-wr-list\], \[data-testid="drawer-left"\]\) \{ flex: 0 0 84px/, 'list narrows to avatars');
  assert.match(css, /\[data-testid="icon-unread-count"\] \{ font-size: 0 !important; width: 12px/, 'unread count shows as a dot');
  assert.match(css, /\[data-testid="cell-frame-secondary"\] > :not\(\[role="gridcell"\]\) \{ display: none/, 'previews are hidden');
});

test('theme also writes the -RGB token twins WhatsApp reads for translucent layers', () => {
  const { w } = boot({ background: '#1e2225' });
  const css = w.document.getElementById('wa-refined').textContent;
  assert.match(css, /--WDS-background-wash-inset-RGB: 30, 34, 37 !important;/, 'loading shimmer token is themed');
  assert.doesNotMatch(css, /--WDS-surface-highlight-RGB/, 'translucent values get no -RGB twin');
});

test('quick menu button is anchored to the title and can be turned off', () => {
  const on = boot().w.document.getElementById('wa-refined').textContent;
  assert.match(on, /\[data-testid="wa-wordmark"\] svg \{ anchor-name: --wr-title; \}/);
  assert.match(on, /#wr-quickmenu \{\s+position: fixed; position-anchor: --wr-title;/);
  const off = boot({ titleMenuButton: false }).w.document.getElementById('wa-refined').textContent;
  assert.match(off, /#wr-quickmenu \{ display: none !important; \}/);
  assert.doesNotMatch(off, /--wr-title/);
});

test('no setting puts :has() in the stylesheet, which restyles the page on every DOM change', () => {
  const variants = [
    {},
    { chatLayout: 'onesided', bubblePadding: 4, listWidth: 420, listHidePreviews: true, listAvatarsOnly: true },
    { navMode: 'hidden', archiveMode: 'filters', hubLayout: 'side', infoLayout: 'center', hiddenFilters: ['label_item_7'] },
    { navMode: 'autohide', archiveMode: 'side', filterMode: 'tabs', infoWidth: 500 },
  ];
  for (const v of variants) assert.doesNotMatch(boot(v).w.document.getElementById('wa-refined').textContent, /:has\(/);
});

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
function page(w, html) {
  const body = w.document.createElement('body');
  body.innerHTML = html;
  w.document.documentElement.append(body);
  return body;
}
const message = (sent, tail) =>
  `<div role="row"><div data-testid="conv-msg-A"><div data-testid="msg-container">${tail ? `<span data-testid="tail-${sent ? 'out' : 'in'}"></span>` : ''}<div><div data-testid="msg-meta">${sent ? '<span aria-label="Read"></span>' : ''}</div></div></div></div></div>`;

test('page state: messages and open surfaces are tagged as the DOM changes', async () => {
  const { w, errors } = boot();
  page(w, `<div id="app"><header data-testid="chatlist-header"></header><div><div id="side"></div></div><div id="main">${message(true, true)}${message(false, false)}</div><div data-testid="drawer-right"><span></span></div></div>`);
  await tick();
  const d = w.document;
  const [out, inn] = d.querySelectorAll('[data-testid="msg-container"]');
  assert.equal(out.getAttribute('data-wr-dir'), 'out');
  assert.equal(out.getAttribute('data-wr-tail'), 'out');
  assert.ok(out.closest('[role="row"]').hasAttribute('data-wr-group'));
  assert.equal(inn.getAttribute('data-wr-dir'), 'in');
  assert.ok(!inn.closest('[role="row"]').hasAttribute('data-wr-group'));
  assert.ok(d.getElementById('side').parentElement.hasAttribute('data-wr-list'));

  // a sent message gets its tick after the bubble mounts
  inn.querySelector('[data-testid="msg-meta"]').innerHTML = '<span aria-label="Sent"></span>';
  d.querySelector('[data-testid="drawer-right"] span').innerHTML = '<div></div>';
  await tick();
  assert.equal(inn.getAttribute('data-wr-dir'), 'out');
  assert.match(d.documentElement.getAttribute('data-wr-ui'), /\blist\b.*\binfo\b/);

  d.querySelector('[data-testid="drawer-right"] span').innerHTML = '';
  await tick();
  assert.doesNotMatch(d.documentElement.getAttribute('data-wr-ui'), /info/);
  assert.deepEqual(errors, []);
});

test('Alt+Down on the last chat stops instead of retrying forever', async () => {
  const { w } = boot();
  page(w, '<div id="side"><div id="pane-side"><div role="row"><div aria-selected="true" tabindex="-1"></div></div></div></div>');
  let calls = 0;
  w.Element.prototype.scrollBy = () => calls++;
  const press = () => w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'ArrowDown', altKey: true }));
  press();
  await tick(200);
  assert.equal(calls, 1, 'a pane that cannot scroll is not retried');
  // a pane that scrolls but never renders the row gives up too
  w.Element.prototype.scrollBy = function () { calls++; this.scrollTop += 76; };
  press();
  await tick(900);
  const after = calls;
  assert.ok(after <= 13);
  await tick(200);
  assert.equal(calls, after);
});

test('the speed menu closes when the page scrolls', async () => {
  const { w } = boot();
  const body = page(w, '<button data-testid="ptt-playback-speed-btn">1.0×</button>');
  body.firstChild.click();
  const items = () => w.document.getElementById('wr-speed').shadowRoot.querySelectorAll('button').length;
  assert.ok(items() > 0);
  w.document.dispatchEvent(new w.Event('scroll'));
  assert.equal(items(), 0);
});

test('cycling filters skips chips that are not filters', () => {
  const { w } = boot();
  page(w, `<div data-testid="chat_list_filters_row">${['all-filter', 'additional-filters', 'label_item_1', 'new-filter'].map((id, i) => `<span><button id="${id}" aria-pressed="${i === 0}"></button></span>`).join('')}</div>`);
  const clicked = [];
  w.document.addEventListener('click', (e) => clicked.push(e.target.id));
  for (const code of ['PageDown', 'PageUp']) w.dispatchEvent(new w.KeyboardEvent('keydown', { code, altKey: true }));
  assert.deepEqual(clicked, ['label_item_1', 'label_item_1']);
});

test('Reset all needs a second click', () => {
  const { w, store, commands } = boot({ bubbleRadius: 3 });
  page(w, '');
  commands[0].fn();
  const reset = () => w.document.getElementById('wa-refined-panel').shadowRoot.querySelector('.reset');
  reset().click();
  assert.equal(JSON.parse(store.get('wa-refined-settings')).bubbleRadius, 3);
  reset().click();
  assert.equal(JSON.parse(store.get('wa-refined-settings')).bubbleRadius, 12);
});

test('the + beside the title toggles the Refined settings panel', async () => {
  const { w, errors } = boot();
  const body = w.document.createElement('body');
  body.innerHTML =
    '<div id="app"><header data-testid="chatlist-header"><header><div><div data-testid="drawer-title-body"><h2>WhatsApp</h2></div></div></header></header></div>';
  w.document.documentElement.append(body);
  w.document.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 100));
  const host = w.document.getElementById('wr-quickmenu');
  assert.ok(host && !host.hidden, 'button is shown on the chat list');
  const btn = host.shadowRoot.querySelector('button');
  btn.click();
  const panel = () => w.document.getElementById('wa-refined-panel').shadowRoot.querySelector('.panel');
  assert.equal(panel().hidden, false, 'first click opens the panel');
  assert.equal(btn.getAttribute('aria-expanded'), 'true');
  btn.click();
  assert.equal(panel().hidden, true, 'second click closes it');
  assert.equal(btn.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(errors, []);
});

test('hidden previews let the list get narrower and adapt rows to its width', () => {
  const { w } = boot({ listWidth: 200, listHidePreviews: true });
  const css = w.document.getElementById('wa-refined').textContent;
  assert.match(css, /var\(--wr-list-w, 200px\) !important; min-width: 180px/, 'narrower minimum without previews');
  assert.match(css, /#pane-side \{ container: wr-list \/ inline-size; \}/, 'list is a size container');
  assert.match(css, /@container wr-list \(max-width: 320px\)/, 'rows adapt when narrow');
  const off = boot({ listWidth: 200, listHidePreviews: true, listAutoCompact: false }).w.document.getElementById('wa-refined').textContent;
  assert.doesNotMatch(off, /@container wr-list/, 'adapting can be turned off');
});

test('sliders name what 0 means instead of showing 0px', () => {
  const { w, commands } = boot();
  w.document.documentElement.append(w.document.createElement('body'));
  commands[0].fn();
  const root = w.document.getElementById('wa-refined-panel').shadowRoot;
  assert.equal(root.querySelector('[data-for="listWidth"]').textContent, 'Default');
  assert.equal(root.querySelector('[data-for="maxContentWidth"]').textContent, '960px');
});

test('privacy blur: off by default, toggled by Alt+B, and nothing is revealed while idle', async () => {
  const { w, store, errors } = boot();
  const root = w.document.documentElement;
  const css = () => w.document.getElementById('wa-refined').textContent;
  page(w, '');
  assert.ok(!root.hasAttribute('data-wr-private'));
  assert.doesNotMatch(css(), /blur\(6px\)/);
  const toggle = () => w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyB', altKey: true }));
  toggle();
  assert.equal(root.getAttribute('data-wr-private'), 'on');
  assert.match(css(), /html\[data-wr-private="on"\] [^{]*:hover/);
  assert.equal(JSON.parse(store.get('wa-refined-settings')).privacyBlur, true);
  toggle();
  assert.ok(!root.hasAttribute('data-wr-private'));
  assert.deepEqual(errors, []);
});

test('privacy blur starts on its own when idle and lifts on input', async () => {
  const { w } = boot({ privacyIdle: 0.1 });
  const root = w.document.documentElement;
  await tick(250);
  assert.equal(root.getAttribute('data-wr-private'), 'idle');
  w.dispatchEvent(new w.Event('pointermove'));
  assert.ok(!root.hasAttribute('data-wr-private'));
});

const press = (w, code, mods = {}) => w.dispatchEvent(new w.KeyboardEvent('keydown', { code, key: code, cancelable: true, ...mods }));
const panelOf = (w) => w.document.getElementById('wa-refined-panel').shadowRoot;
const stored = (store) => JSON.parse(store.get('wa-refined-settings'));
const CHAT = '<div id="app"><div><div id="side"></div></div><div id="main"><span data-testid="conversation-info-header-chat-title">Test chat</span></div></div>';

test('the palette follows the theme WhatsApp itself uses', async () => {
  const { w, commands } = boot({ lightBackground: '#fafafa' });
  const css = () => w.document.getElementById('wa-refined').textContent;
  const body = page(w, CHAT);
  body.className = 'dark';
  await tick();
  assert.match(css(), /--WDS-surface-default: #0f1112/);
  commands[0].fn();
  body.className = '';
  body.append(w.document.createElement('p'));
  await tick();
  assert.match(css(), /--WDS-surface-default: #fafafa/);
  assert.equal(panelOf(w).querySelector('[data-chat-color="background"]').value, '#fafafa', 'an open panel follows');
});

test('a chat can have its own colors, stored without its name', async () => {
  const { w, store, commands, errors } = boot();
  page(w, CHAT).className = 'dark';
  await tick();
  commands[0].fn();
  const input = panelOf(w).querySelector('[data-chat-color="accent"]');
  input.value = '#ff0000';
  input.dispatchEvent(new w.Event('input', { bubbles: true }));
  const chatCss = () => w.document.getElementById('wa-refined-chat').textContent;
  assert.match(chatCss(), /^#main \{[^]*--WDS-accent: #ff0000/);
  assert.doesNotMatch(store.get('wa-refined-settings'), /Test chat/);
  w.document.querySelector('#main span').textContent = 'Another chat';
  await tick();
  assert.equal(chatCss(), '');
  w.document.querySelector('#main span').textContent = 'Test chat';
  await tick();
  assert.match(chatCss(), /#ff0000/);
  assert.deepEqual(errors, []);
});

test('focus mode needs an open chat, and searching chats leaves it', async () => {
  const { w } = boot();
  const root = w.document.documentElement;
  const body = page(w, '<div id="side"></div>');
  press(w, 'KeyZ', { altKey: true });
  assert.ok(!root.hasAttribute('data-wr-focus'));
  body.innerHTML = CHAT;
  press(w, 'KeyZ', { altKey: true });
  assert.ok(root.hasAttribute('data-wr-focus'));
  press(w, 'KeyK', { ctrlKey: true });
  assert.ok(!root.hasAttribute('data-wr-focus'));
});

test('shortcuts can be changed, turned off and restored, and conflicts are refused', () => {
  const { w, store, commands } = boot();
  page(w, '');
  commands[0].fn();
  const btn = panelOf(w).getElementById('k-privacy');
  const record = (code, mods) => { btn.click(); press(w, code, mods); };
  record('KeyP', { altKey: true });
  assert.equal(btn.textContent, 'Alt + P');
  press(w, 'KeyB', { altKey: true });
  assert.ok(!stored(store).privacyBlur, 'the old keys no longer work');
  press(w, 'KeyP', { altKey: true });
  assert.equal(stored(store).privacyBlur, true);
  record('KeyZ', { altKey: true });
  assert.match(panelOf(w).querySelector('.keys .note').textContent, /Already used/);
  press(w, 'KeyQ');
  assert.match(panelOf(w).querySelector('.keys .note').textContent, /Include Ctrl or Alt/);
  press(w, 'Backspace');
  assert.equal(btn.textContent, 'Off');
  record('Enter');
  assert.equal(btn.textContent, 'Alt + B');
  assert.deepEqual(stored(store).shortcuts, {});
});

test('reset and presets can be undone', () => {
  const { w, store, commands } = boot({ bubbleRadius: 3 });
  page(w, '');
  commands[0].fn();
  const reset = panelOf(w).querySelector('.reset');
  reset.click();
  reset.click();
  assert.equal(stored(store).bubbleRadius, 12);
  panelOf(w).querySelector('.undo').click();
  assert.equal(stored(store).bubbleRadius, 3);
  panelOf(w).querySelectorAll('.preset')[1].click();
  assert.equal(stored(store).background, '#000000');
  assert.equal(stored(store).bubbleRadius, 3);
  panelOf(w).querySelector('.undo').click();
  assert.equal(stored(store).background, '#0f1112');
});

test('import keeps valid values and drops the rest', async () => {
  const { w, store, commands } = boot();
  page(w, '');
  commands[0].fn();
  const load = async (text) => {
    const input = panelOf(w).querySelector('.backup input');
    Object.defineProperty(input, 'files', { value: [{ text: async () => text }], configurable: true });
    input.dispatchEvent(new w.Event('change'));
    await tick(20);
  };
  await load('{"other":1}');
  assert.match(panelOf(w).querySelector('.backup .note').textContent, /nothing changed/);
  await load(JSON.stringify({ app: 'whatsapp-web-refined', format: 1, settings: {
    background: 'red;} body{display:none', accent: '#123456', bubbleRadius: 9999, compactMessages: false, voiceRate: '"; }', sentStyle: 'tinted',
    font: 'x; } * { display: none', shortcuts: { panel: 'KeyA' }, chatThemes: { abc: { dark: { accent: 'url(x)' } } }, unknown: 1,
  } }));
  const s = stored(store);
  assert.deepEqual(
    [s.background, s.accent, s.bubbleRadius, s.compactMessages, s.voiceRate, s.sentStyle, s.shortcuts, s.chatThemes, s.unknown],
    ['#0f1112', '#123456', 12, false, null, 'tinted', {}, {}, undefined],
  );
  assert.doesNotMatch(s.font, /display/);
});

test('reduced motion and custom CSS', () => {
  const { w } = boot({ motionMode: 'reduced', customCss: '#main { color: red' });
  assert.ok(w.document.documentElement.hasAttribute('data-wr-still'));
  assert.equal(w.document.getElementById('wa-refined-custom').textContent, '#main { color: red');
  assert.doesNotMatch(w.document.getElementById('wa-refined').textContent, /color: red/);
});

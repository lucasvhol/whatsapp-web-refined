// Smoke test: runs the userscript the way Tampermonkey does (strict mode, at document-start, with
// GM_* functions) inside jsdom, then opens the settings panel. Catches startup crashes and
// strict-mode errors, which Tampermonkey hides from the page console.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const source = readFileSync(new URL('../whatsapp-web-refined.user.js', import.meta.url), 'utf8');

const opened = [];
after(() => opened.forEach((w) => w.close()));

function boot(stored = null) {
  const dom = new JSDOM('<!doctype html><html lang="pt-BR"><head></head><body><div id="app"></div></body></html>', {
    url: 'https://web.whatsapp.com/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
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
  assert.match(css, /:is\(div:has\(> #side\), \[data-testid="drawer-left"\]\) \{ flex: 0 1 var\(--wr-list-w, 420px\)/, 'chat list and left drawer widths are applied');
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
  assert.match(css, /html\[data-wr-avatars\]:not\(:has\(\[data-testid="drawer-left"\] header\)\) :is\(div:has\(> #side\), \[data-testid="drawer-left"\]\) \{ flex: 0 0 84px/, 'list narrows to avatars');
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
  assert.match(on, /#wr-quickmenu \{\n  position: fixed; position-anchor: --wr-title;/);
  const off = boot({ titleMenuButton: false }).w.document.getElementById('wa-refined').textContent;
  assert.match(off, /#wr-quickmenu \{ display: none !important; \}/);
  assert.doesNotMatch(off, /--wr-title/);
});

test('grip visibility rules are valid CSS (no nested :has)', () => {
  const { w } = boot({ listWidth: 420 });
  const css = w.document.getElementById('wa-refined').textContent;
  for (const line of css.split('\n').filter((l) => l.includes('#wr-grip') && l.includes('display: none'))) {
    assert.doesNotMatch(line, /:has\([^)]*:has\(/, `nested :has in: ${line}`);
  }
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

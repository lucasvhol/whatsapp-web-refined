/* ───────────────────────── entry in WhatsApp's own settings ───────────────────────── */

// WA's settings list (Perfil, Conta, Privacidade…) lives in data-testid="me-tab-drawer".
// Its "Atalhos do teclado" row is cloned, so the entry inherits WA's exact styling, then
// relabelled; it opens this panel docked over the same column, like a native settings page.
const pt = () => (document.documentElement.lang || navigator.language).startsWith('pt');
const TUNE_ICON =
  '<path d="M3 17v2h6v-2H3ZM3 5v2h10V5H3Zm10 16v-2h8v-2h-8v-2h-2v6h2ZM7 9v2H3v2h4v2h2V9H7Zm14 4v-2H11v2h10Zm-6-4h2V7h4V5h-4V3h-2v6Z"/>';

function injectSettingsEntry() {
  const drawer = document.querySelector('[data-testid="me-tab-drawer"]');
  if (!drawer) {
    if (panelRoot?.host.dataset.mode === 'docked') togglePanel(false);
    return;
  }
  if (drawer.querySelector('[data-testid="li-wa-refined"]')) return;
  const model = drawer.querySelector('[data-testid="li-keyboard-shortcuts"]');
  if (!model) return;
  const entry = model.cloneNode(true);
  entry.setAttribute('data-testid', 'li-wa-refined');
  entry.removeAttribute('aria-selected');
  const svg = entry.querySelector('svg');
  if (svg) {
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.innerHTML = `<title>wa-refined</title>${TUNE_ICON}`;
  }
  const texts = [...entry.querySelectorAll('span')].filter((el) => el.childElementCount === 0 && el.textContent.trim());
  if (texts[0]) texts[0].textContent = 'WhatsApp Refined';
  if (texts[1]) texts[1].textContent = pt() ? 'Tema, layout, mídia e atalhos' : 'Theme, layout, media and shortcuts';
  entry.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    togglePanel(true, 'docked');
  });
  model.after(entry);
}
setInterval(injectSettingsEntry, 1000);
document.addEventListener('click', () => setTimeout(injectSettingsEntry, 250), true);

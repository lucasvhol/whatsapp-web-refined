/* ───────────────────────── stylesheet ───────────────────────── */

// WhatsApp marks its dark theme with body.dark. Tokens this script does not set come from WhatsApp's own
// theme, so the palette has to match it instead of being a separate choice; see syncScheme().
let lightNow = false;
const withPalette = (s) =>
  lightNow ? { ...s, ...Object.fromEntries(COLOR_KEYS.map((k) => [k, s[lightKey(k)]])) } : s;

// expects withPalette() settings
function themeTokens(s, selector = ':root') {
  const bg = s.background;
  // raised surfaces get lighter on dark, and stay near white with slightly darker fields on light
  const elevated = lightNow ? mix(bg, '#ffffff', 0.5) : mix(bg, '#ffffff', 0.04);
  const elevatedEmph = lightNow ? mix(bg, s.text, 0.05) : mix(bg, '#ffffff', 0.075);
  const accentDeem = mix(s.accent, bg, 0.8);

  const t = {
    // surfaces
    'background-wash-plain': bg,
    'background-wash-inset': bg,
    'surface-default': bg,
    'background-elevated-wash-plain': elevated,
    'background-elevated-wash-inset': elevated,
    'surface-elevated-default': elevated,
    'surface-emphasized': elevated,
    'surface-elevated-emphasized': elevatedEmph,
    'surface-highlight': alpha(s.text, 0.06),
    'surface-pressed': alpha(s.text, 0.12),
    // chat
    'systems-chat-background-wallpaper': lightNow ? mix(bg, s.text, 0.06) : mix(bg, '#000000', 0.3),
    'systems-chat-foreground-wallpaper': alpha(lightNow ? '#000000' : '#ffffff', s.wallpaperDoodles / 100),
    'systems-chat-surface-composer': elevatedEmph,
    'systems-chat-surface-tray': bg,
    'systems-bubble-surface-incoming': s.bubbleIn,
    'systems-bubble-surface-outgoing': s.bubbleOut,
    'systems-bubble-surface-system': elevated,
    'systems-bubble-surface-business': elevated,
    'systems-bubble-surface-e2e': elevated,
    'systems-bubble-content-deemphasized': alpha(s.text, 0.58),
    // text and lines
    'content-default': s.text,
    'content-action-default': s.text,
    'content-deemphasized': alpha(s.text, 0.58),
    'lines-divider': alpha(s.text, 0.06),
    'lines-outline-deemphasized': alpha(s.text, 0.07),
    // accent and the raw green scale WA uses for badges and chips
    'accent': s.accent,
    'accent-deemphasized': accentDeem,
    'content-action-emphasized': s.accent,
    'content-external-link': s.accent,
    'persistent-always-branded': s.accent,
    'components-filter-surface-selected': accentDeem,
    'green-400': mix(s.accent, '#ffffff', 0.08),
    'green-450': s.accent,
    'green-500': mix(s.accent, '#000000', 0.12),
    'green-800': accentDeem,
  };

  // WA also reads an "-RGB" twin of most tokens as rgba(var(--WDS-x-RGB), a), e.g. the
  // loading screen's logo shimmer. Without it those layers keep WA's own #161717 and
  // show up as boxes on any other background.
  const wds = Object.entries(t).flatMap(([k, v]) => [
    `--WDS-${k}: ${v} !important;`,
    ...(/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v) ? [`--WDS-${k}-RGB: ${hexToRgb(v).join(', ')} !important;`] : []),
  ]);
  const legacy = [
    `--input-border-active: ${s.accent} !important;`,
    `--button-alternative: ${s.accent} !important;`,
    `--ptt-draft-thumb: ${s.accent} !important;`,
    `--bubble-meta: ${alpha(s.text, 0.55)} !important;`,
    `--bubble-meta-icon: ${alpha(s.text, 0.55)} !important;`,
  ];
  return `${selector} {\n  ${[...wds, ...legacy].join('\n  ')}\n}`;
}

function bubbleCss(s) {
  const C = '#main [data-testid="msg-container"]';
  const SURF = `${C} > div:first-of-type`;
  const OUT = `${C}[data-wr-dir="out"] > div:first-of-type`;
  const IN = `${C}[data-wr-dir="in"] > div:first-of-type`;
  const css = [];

  if (s.bubbleRadius > 0) {
    css.push(`${SURF} { border-radius: ${s.bubbleRadius}px !important; }
#main :is([data-testid="tail-in"], [data-testid="tail-out"]) { display: none !important; }`);
    if (s.bubbleGroupCorner) {
      const r = Math.min(4, s.bubbleRadius);
      css.push(`${C}[data-wr-tail="in"] > div:first-of-type { border-top-left-radius: ${r}px !important; }
${C}[data-wr-tail="out"] > div:first-of-type { border-top-right-radius: ${r}px !important; }`);
    }
  }

  const line = alpha(s.text, s.bubbleBorderAlpha / 100);
  const drop = SHADOWS[s.bubbleShadow] ?? [];
  const inShadow = [...(s.bubbleBorderIn > 0 ? [`inset 0 0 0 ${s.bubbleBorderIn}px ${line}`] : []), ...drop];
  let outBorder = s.bubbleBorderOut > 0 ? `inset 0 0 0 ${s.bubbleBorderOut}px ${line}` : null;
  if (s.sentStyle === 'outlined') outBorder = `inset 0 0 0 ${Math.max(1.5, s.bubbleBorderOut)}px color-mix(in srgb, var(--WDS-accent) 55%, transparent)`;
  const outShadow = [...(outBorder ? [outBorder] : []), ...(s.sentStyle === 'outlined' ? [] : drop)];
  css.push(`${IN} { box-shadow: ${inShadow.join(', ') || 'none'} !important; }
${OUT} { box-shadow: ${outShadow.join(', ') || 'none'} !important; }`);

  if (s.sentStyle === 'tinted') css.push(`${OUT} { background: color-mix(in srgb, var(--WDS-accent) 14%, transparent) !important; }`);
  if (s.sentStyle === 'outlined') css.push(`${OUT} { background: color-mix(in srgb, var(--WDS-accent) 5%, transparent) !important; }`);

  if (s.messageFontSize && s.messageFontSize !== 13) {
    css.push(`#main [data-testid="selectable-text"] { font-size: ${s.messageFontSize}px !important; line-height: ${Math.round(s.messageFontSize * 1.45)}px !important; }`);
  }
  if (s.bubblePadding > 0) {
    css.push(`${C}:not([data-wr-media]) > div:first-of-type { padding: ${s.bubblePadding}px ${s.bubblePadding + 2}px !important; }`);
  }
  if (s.metaOnHover) {
    css.push(`#main [data-testid="msg-meta"] { opacity: 0; transition: opacity .15s; }
#main [role="row"]:is(:hover, :focus-within) [data-testid="msg-meta"] { opacity: 1; }`);
  }
  if (s.bubbleMaxWidth > 0) {
    css.push(`#main [data-testid="msg-container"] { max-width: min(65%, ${s.bubbleMaxWidth}px) !important; }`);
  }
  if (s.chatLayout === 'onesided') css.push(oneSidedCss(s));
  return css.join('\n');
}

// Telegram-like layout. Verified: the bubble's parent is a flex column whose align-items
// is flow-end for sent messages. An auto end margin on the bubble overrides that, and
// nothing else may change: resetting align-items on the outer columns shrank them to
// their content, and the bubble's max-width (65% of its parent) then wrapped text
// letter by letter. Avatars are a pseudo-element on the first bubble of each group
// (the one that owns the tail), using URLs syncConversationAvatars() exposes.
function oneSidedCss(s) {
  const C = '#main [data-testid="msg-container"]';
  const css = [`
${C} { margin-inline: 0 auto !important; }
#main :is([data-testid="tail-in"], [data-testid="tail-out"]) { display: none !important; }
${C} > div:first-of-type { border-radius: ${Math.max(s.bubbleRadius, 10)}px !important; }`];
  if (s.chatAvatars) {
    const avatar = (v) => `
content: ""; position: absolute; left: -40px; top: 0; width: 32px; height: 32px; border-radius: 50%;
background: ${v} center / cover no-repeat, var(--WDS-surface-elevated-emphasized, #242626);
box-shadow: 0 0 0 1px ${alpha(s.text, 0.06)};`;
    css.push(`
${C}[data-wr-tail] { position: relative; }
${C}[data-wr-tail][data-wr-dir="out"]::after {${avatar('var(--wr-avatar-me, none)')} }
#main:not([data-wr-native-avatars]) [data-testid="msg-container"][data-wr-tail][data-wr-dir="in"]::after {${avatar('var(--wr-avatar-peer, none)')} }`);
  }
  return css.join('\n');
}

// Selectors for the page state kept by syncPage(): html[data-wr-ui~="menu"] and friends.
const ui = (name) => `html[data-wr-ui~="${name}"]`;
const uiAny = (...names) => `:is(${names.map(ui).join(', ')})`;
const TITLE_HDR = 'header[data-wr-listhdr]';

function archiveCss(s) {
  const BTN = '#pane-side > [data-testid="chatlist-panel-archived-button"]';
  const mode = effectiveArchiveMode(s);
  // Icon mode: z-index 400 is needed to stay clickable above WA's full-size transparent
  // layers, so the icon is hidden whenever a drawer, menu, dialog or the viewer is open.
  if (mode === 'hidden') return `${BTN} { display: none !important; }`;
  if (mode === 'compact') {
    return `
${BTN}, ${BTN} > div, ${BTN} > div > div { height: 34px !important; min-height: 0 !important; }
${BTN} > div > div:nth-child(2) span { font-size: 13px !important; color: var(--WDS-content-deemphasized) !important; }
${BTN} svg { width: 18px; height: 18px; opacity: .7; }`;
  }
  if (!ICON_PLACES.has(mode)) return '';

  // Our own button, positioned with CSS anchor positioning against a WA element.
  // z-index 400 keeps it clickable above WA's full-size transparent layers, so it is
  // hidden whenever a menu, dialog or the viewer is open.
  const anchors = {
    title: TITLE_HDR,
    side: `[data-testid="navbar-primary-section"] > div:first-child`,
    filters: `[data-testid="chat_list_filters_row"]`,
  };
  const place = {
    // left of the ⋮ and + buttons (they end 20px from the edge, 48px apart)
    title: 'top: anchor(top); height: anchor-size(height); right: calc(anchor(right) + 116px);',
    // under the last visible section icon, sized like the native ones
    side: 'top: calc(anchor(bottom) + 8px); left: anchor(left); width: anchor-size(width); height: 40px; justify-content: center;',
    filters: 'top: anchor(top); height: anchor-size(height); right: calc(anchor(right) + 10px);',
  };
  const coveredBy = ['menu', 'dialog', 'viewer'];
  if (mode !== 'side') coveredBy.push('drawer');
  return `
${BTN} { display: none !important; }
${anchors[mode]} { anchor-name: --wr-archive-anchor; }
${mode === 'filters' ? '[data-testid="chat_list_filters_row"] { padding-inline-end: 52px !important; }' : ''}
#wr-archive {
position: fixed; position-anchor: --wr-archive-anchor; z-index: 400;
${place[mode]}
display: flex; align-items: center;
}
#wr-archive[hidden], ${uiAny(...coveredBy)} #wr-archive { display: none !important; }`;
}

// Quick menu: our + button sits right after the title (the wordmark, or the plain title text
// where WA shows no wordmark) and toggles the Refined settings panel. Hidden wherever the title is covered.
function quickMenuCss(s) {
  if (!s.titleMenuButton) return '#wr-quickmenu { display: none !important; }';
  // both get the name; the wordmark comes later in tree order, so it wins when present
  return `
${TITLE_HDR} [data-testid="drawer-title-body"] h2,
${TITLE_HDR} [data-testid="wa-wordmark"] svg { anchor-name: --wr-title; }
#wr-quickmenu {
position: fixed; position-anchor: --wr-title; z-index: 400;
top: calc(anchor(center) - 16px); left: calc(anchor(right) + 6px);
}
#wr-quickmenu[hidden], ${uiAny('dialog', 'viewer', 'drawer')} #wr-quickmenu { display: none !important; }`;
}

// Media gallery ("Mídias"). WhatsApp always lays it out in 5 columns and computes row heights from the
// gallery's width, so the compact mode sizes the gallery to 5 tiles and lets WhatsApp do the layout.
function hubCss(s) {
  const H = '[data-testid="media-hub-modal"]';
  const BAR = `${H} [data-testid="popup-contents"] > div:first-child`;
  const HDR = `${H} [data-wr-hub-head]`;
  const css = [`${H} { anchor-name: --wr-hub; }`];
  if (s.hubLayout !== 'default') {
    const tile = Math.min(260, Math.max(70, Number(s.hubTile) || 120));
    css.push(`
${H} { height: calc(100% - 32px) !important; max-height: none !important; }
/* narrow only on the Mídias tab; Documentos and Links are tables that need the room */
${H}[data-wr-hub-tab="media"] {
width: min(calc(5 * ${tile}px + 18px), calc(100vw - 32px)) !important; min-width: 0 !important; max-width: none !important;
}
${H} [data-testid="popup-contents"] { height: 100% !important; max-height: none !important; display: flex !important; flex-direction: column !important; }
${H} [data-testid="popup-contents"] > :last-child { flex: 1 1 0 !important; min-height: 0 !important; height: auto !important; }
${BAR} { flex-wrap: wrap !important; height: auto !important; row-gap: 0; }
${BAR} > :first-child { flex: 1 1 0 !important; min-width: 0 !important; }
${BAR} > :first-child span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
${BAR} > [data-wr-hub-tabs] { order: 2; flex: 1 0 100% !important; }
${BAR} [role="tablist"] { width: 100% !important; }
${BAR} [role="tab"] { flex: 1 1 0 !important; min-width: 0 !important; white-space: nowrap; }
${BAR} > :last-child:not([data-wr-hub-tabs]) { order: 1; flex: 0 0 auto !important; width: auto !important; }`);
    if (s.hubLayout === 'side') {
      // the parent is a column flexbox, so align-items is the horizontal axis
      css.push(`[data-wr-hub-wrap] { align-items: flex-end !important; padding-right: 16px; box-sizing: border-box; }
${H} { animation: wr-hub-side .28s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes wr-hub-side { from { opacity: 0; transform: translateX(24px); } }`);
    }
  }
  if (s.hubTidyHeaders) {
    // WhatsApp reserves a fixed 84px for each header in its row math, so the height stays and the text moves down
    css.push(`
${HDR} { display: flex !important; align-items: baseline !important; gap: 8px; height: 84px; box-sizing: border-box;
padding: 0 12px 10px !important; flex-direction: row !important; justify-content: flex-start !important; align-content: flex-end; flex-wrap: wrap; }
${HDR} > :first-child { font-size: 15px !important; font-weight: 600 !important; color: var(--WDS-content-default) !important; }
${HDR} > :nth-child(2) { font-size: 13px !important; color: var(--WDS-content-deemphasized) !important; }`);
  }
  if (s.hubDatePill) {
    css.push(`#wr-hubpill { position: fixed; position-anchor: --wr-hub; z-index: 2147483640;
top: calc(anchor(top) + var(--wr-hubpill-top, 80px)); left: anchor(center); translate: -50% 0;
pointer-events: none; transition: opacity .25s, transform .25s cubic-bezier(0.16, 1, 0.3, 1); }
#wr-hubpill:not([data-on]) { opacity: 0; transform: translateY(-6px); }
html:not([data-wr-ui~="hub"]) #wr-hubpill { display: none; }`);
  } else {
    css.push('#wr-hubpill { display: none; }');
  }
  return css.join('\n');
}

function viewerCss(s) {
  const V = '[data-wr-viewer]';
  const css = [];
  if (s.videoSpeedMenu) {
    // anchored inside the video's bottom-right corner; hidden with the rest of the controls when idle
    css.push(`[data-testid="media-viewer-modal"] video { anchor-name: --wr-video; }
#wr-vspeed { position: fixed; position-anchor: --wr-video; z-index: 2147483645;
bottom: calc(anchor(bottom) + 14px); right: calc(anchor(right) + 14px); transition: opacity .3s; }
html:not([data-wr-ui~="video"]) #wr-vspeed { display: none; }
html[data-wr-idle] #wr-vspeed { opacity: 0; }`);
  } else {
    css.push(`#wr-vspeed { display: none; }`);
  }
  if (s.voiceSpeedMenu && s.voiceRate) {
    const label = fmtRate(s.voiceRate).replace(/"/g, '');
    css.push(`[data-testid="ptt-playback-speed-btn"] { font-size: 0 !important; }
[data-testid="ptt-playback-speed-btn"]::after { content: "${label}"; font-size: 12px; }`);
  }
  css.push(hubCss(s));
  if (s.hubCaptionsOnHover) {
    css.push(`[data-testid="media-hub-modal"] [data-testid="media-canvas"] > div:first-child { opacity: 0; transition: opacity .15s; }
[data-testid="media-hub-modal"] [role="gridcell"]:hover [data-testid="media-canvas"] > div:first-child { opacity: 1; }`);
  }
  if (s.viewerBackdrop !== 'opaque') {
    css.push(`
${V} { background: ${alpha(s.background, 0.8)} !important; ${s.viewerBackdrop === 'blur' ? 'backdrop-filter: blur(14px) saturate(1.1);' : ''} }
${V} > div:first-child [data-testid="cell-frame-container"] { background: transparent !important; }
${V} > div:first-child { background: linear-gradient(${alpha(s.background, 0.92)}, ${alpha(s.background, 0.6)} 70%, transparent) !important; }
[data-wr-strip-bar] { background: linear-gradient(transparent, ${alpha(s.background, 0.6)} 30%, ${alpha(s.background, 0.92)}) !important; }`);
    // The bars used to be fully transparent, so the chat header and list behind the
    // viewer showed through them: "WhatsApp" under the sender name and the call and
    // search icons between the viewer's own icons. A fading backdrop keeps them legible.
  }
  if (s.viewerStrip === 'hidden') css.push(`[data-wr-strip-bar] { display: none !important; }`);
  if (s.viewerStrip === 'centered' || s.viewerStrip === 'compact') {
    // WA lists thumbnails from the left and only scrolls far enough to show the current
    // one, so the latest photo sits at the far right of a half-empty bar. Side padding
    // lets any thumbnail, first or last, scroll to the middle (see centerStrip()).
    css.push(`[data-wr-strip-bar] [role="list"] { padding-inline: calc(50% - 40px) !important; box-sizing: border-box !important; scrollbar-width: none; }
[data-wr-strip-bar] [role="listitem"] { transition: opacity .2s, transform .2s cubic-bezier(0.16, 1, 0.3, 1); }
[data-wr-strip-bar] [role="listitem"]:not([tabindex="0"]) { opacity: .55; }
[data-wr-strip-bar] [role="listitem"]:hover { opacity: 1; }`);
  }
  if (s.viewerStrip === 'compact') css.push(`[data-wr-strip-bar] { zoom: .72; }`);
  if (s.viewerTrimIcons) css.push(`${V} [data-wr-trim] { display: none !important; }`);
  if (s.viewerImmersive) {
    css.push(`
${V} > div:first-child, [data-wr-strip-bar], ${V} > div:nth-child(2) > div:not(:nth-child(2)) { transition: opacity .3s ease; }
html[data-wr-idle] :is(${V} > div:first-child, [data-wr-strip-bar], ${V} > div:nth-child(2) > div:not(:nth-child(2))) { opacity: 0; }
html[data-wr-idle] ${V} { cursor: none; }`);
  }
  return css.join('\n');
}

// Chat list and contact/group info sizes. The main screen is a flex row:
// [navbar] [div > #side, flex 0 0 30%] [div > #main, flex 1] [drawer-right]. drawer-right
// is always present; while closed it holds one empty <span>, while open its content sits in
// absolutely positioned layers that fill it, so changing its box resizes or moves the panel.
// Sizes read --wr-*-w/h first, which the drag grips set while dragging (see startGripDrag).
const LIST_SEL = 'div[data-wr-list]';
// WA keeps a second, overlay row for drawers: drawer-left (settings, archived, new chat) at the
// list's 30% and drawer-middle after it, whose 1px left border shows over the chat. Both follow
// the list's size so that line stays on the list edge.
const DRAWER_LEFT = '[data-testid="drawer-left"]';
const INFO_OPEN = '[data-testid="drawer-right"][data-wr-open]';
const OVERLAYS = '[data-wr-viewer], [data-testid="media-viewer-modal"], [data-testid="media-hub-modal"], [role="dialog"]';

function panelsCss(s) {
  const L = PANEL_LIMITS;
  const css = [`${LIST_SEL} { anchor-name: --wr-list; }\n${INFO_OPEN} { anchor-name: --wr-info; }`];
  const center = s.infoLayout === 'center';
  if (s.listWidth > 0) {
    css.push(`:is(${LIST_SEL}, ${DRAWER_LEFT}) { flex: 0 1 var(--wr-list-w, ${s.listWidth}px) !important; min-width: ${listMin(s)}px !important; max-width: none !important; }
${DRAWER_LEFT} + [data-testid="drawer-middle"] { min-width: ${L.main}px !important; }`);
  }
  if (s.listWidth > 0 || (!center && s.infoWidth > 0)) {
    css.push(`${LIST_SEL} + div { min-width: ${L.main}px !important; }`);
  }
  if (!center && s.infoWidth > 0) {
    css.push(`${INFO_OPEN} { flex: 0 1 var(--wr-info-w, ${s.infoWidth}px) !important; min-width: ${L.info}px !important; max-width: none !important; }`);
  }
  if (center) {
    const w = s.infoWidth > 0 ? s.infoWidth : L.popupWidth;
    // The 100vmax spread shadow dims the page behind the popup without an extra element. z-index 400
    // sits in WA's own layer: above the chat, below the media viewer and gallery (500).
    css.push(`
${INFO_OPEN} {
position: fixed !important; inset: 0 !important; margin: auto !important; z-index: 400 !important;
width: min(var(--wr-info-w, ${w}px), calc(100vw - 32px)) !important; min-width: 0 !important; max-width: none !important;
height: min(var(--wr-info-h, ${s.infoHeight}vh), calc(100vh - 32px)) !important; flex: none !important;
border-radius: 16px !important; overflow: hidden !important;
box-shadow: 0 0 0 100vmax rgba(0, 0, 0, .45), 0 28px 70px -16px rgba(0, 0, 0, .65), 0 0 0 1px ${alpha(s.text, 0.08)} !important;
animation: wr-info-pop .24s cubic-bezier(0.16, 1, 0.3, 1) !important;
}
@keyframes wr-info-pop { from { opacity: 0; transform: scale(.96); } }`);
  }
  if (s.resizeGrips) {
    css.push(`
:is(#wr-grip-list, #wr-grip-info, #wr-grip-info-h) { position: fixed; z-index: 1001; }
#wr-grip-list { position-anchor: --wr-list; top: anchor(top); bottom: anchor(bottom); left: calc(anchor(right) - 3px); width: 6px; cursor: col-resize; }
#wr-grip-info { position-anchor: --wr-info; top: anchor(top); bottom: anchor(bottom); left: calc(anchor(${center ? 'right' : 'left'}) - 3px); width: 6px; cursor: col-resize; }
#wr-grip-info-h { position-anchor: --wr-info; left: anchor(left); right: anchor(right); top: calc(anchor(bottom) - 3px); height: 6px; cursor: row-resize; }
${center ? '' : '#wr-grip-info-h { display: none !important; }'}
html:not([data-wr-ui~="list"]) #wr-grip-list { display: none !important; }
html:not([data-wr-ui~="info"]) :is(#wr-grip-info, #wr-grip-info-h) { display: none !important; }
${uiAny('viewer', 'hub', 'dialog')} :is(#wr-grip-list, #wr-grip-info, #wr-grip-info-h) { display: none !important; }
html[data-wr-resizing] { cursor: var(--wr-resize-cursor) !important; user-select: none !important; }
html[data-wr-resizing] #app { pointer-events: none; }`);
  } else {
    css.push(':is(#wr-grip-list, #wr-grip-info, #wr-grip-info-h) { display: none !important; }');
  }
  return css.join('\n');
}

// Chat list rows: [role=row] > gridcell > div > cell-frame-container, which holds the avatar
// <div> and a content <div> with cell-frame-title (name and time) above cell-frame-secondary
// (last message, then a gridcell with pin, mute and data-testid="icon-unread-count").
// Rows are virtualized at a fixed 76px, so both modes restyle a row without changing its height.
// Avatars-only is keyed on html[data-wr-avatars] so the list grip can switch it while dragging.
function chatListCss(s) {
  const ROW = '#pane-side [role="row"]';
  const FRAME = `${ROW} [data-testid="cell-frame-container"]`;
  const BADGE = '[data-testid="icon-unread-count"]';
  const ON = 'html[data-wr-avatars]';
  const css = [];
  // a left drawer (settings, archived, new chat) opens over the list, so it gets its width back
  css.push(`
${ON}:not([data-wr-ui~="drawer"]) :is(${LIST_SEL}, ${DRAWER_LEFT}) { flex: 0 0 ${AVATAR_LIST.width}px !important; min-width: 0 !important; max-width: none !important; }
${ON} #side > :not(#pane-side), ${ON} #pane-side > [data-testid="chatlist-panel-archived-button"], ${ON} :is(#wr-archive, #wr-quickmenu) { display: none !important; }
${ON} #pane-side { overflow-x: hidden !important; scrollbar-width: none; }
${ON} ${ROW} { anchor-scope: --wr-avatar; }
${ON} ${FRAME} { justify-content: center !important; padding-inline: 0 !important; }
${ON} ${FRAME} > div:first-child { anchor-name: --wr-avatar; }
${ON} ${FRAME} > div:nth-child(2) { visibility: hidden !important; flex: 0 0 0 !important; width: 0 !important; min-width: 0 !important; padding: 0 !important; margin: 0 !important; overflow: visible !important; }`);
  if (s.listUnreadBadge === 'off') {
    css.push(`${ON} ${FRAME} ${BADGE} { display: none !important; }`);
  } else {
    // fixed + anchor-scope pins the badge to its own row's avatar, out of the hidden column
    css.push(`${ON} ${FRAME} ${BADGE} { visibility: visible !important; position: fixed !important; position-anchor: --wr-avatar;
top: calc(anchor(top) + 6px); right: calc(anchor(right) + 2px); margin: 0 !important;
box-shadow: 0 0 0 2px var(--WDS-surface-default, #111b21); }`);
    if (s.listUnreadBadge === 'dot') {
      css.push(`${ON} ${FRAME} ${BADGE} { font-size: 0 !important; width: 12px !important; height: 12px !important; min-width: 0 !important; padding: 0 !important; border-radius: 50% !important; }`);
    }
  }
  if (s.listHidePreviews) {
    // keep the gridcell with the unread count and pin; the rest of the line is the preview
    css.push(`
${FRAME} [data-testid="cell-frame-secondary"] > :not([role="gridcell"]) { display: none !important; }
${FRAME} [data-testid="cell-frame-secondary"] { justify-content: flex-end !important; }`);
    if (s.listAutoCompact) {
      // The list is a size container, so rows adapt to its width however it was set (slider, drag,
      // window size). Below 320px: a slimmer avatar column, the time on its own line under the
      // name, and the pin and unread badges lifted onto that line. The 76px row height stays.
      const NARROW = `html:not([data-wr-avatars]) ${FRAME}`;
      css.push(`
#pane-side { container: wr-list / inline-size; }
@container wr-list (max-width: 320px) {
${NARROW} { margin-inline: 6px !important; }
${NARROW} > div:first-child > div { padding-inline: 4px 10px !important; }
${NARROW} > div:nth-child(2) [data-wr-titlecell] { flex-wrap: wrap !important; }
${NARROW} [data-testid="cell-frame-title"] { flex: 1 0 100% !important; }
${NARROW} [data-testid="cell-frame-primary-detail"] { margin: 0 !important; line-height: 20px; }
${NARROW} [data-testid="cell-frame-secondary"] { margin-top: -20px !important; pointer-events: none; }
${NARROW} [data-testid="cell-frame-secondary"] > * { pointer-events: auto; }
}`);
    }
  }
  return css.join('\n');
}

// Privacy blur. html[data-wr-private] is "on" (hover reveals) or "idle" (nothing does, because the
// pointer may be resting on a chat); see syncPrivacy().
function privacyCss(s) {
  if (!s.privacyBlur && !s.privacyIdle) return '';
  const ROW = '#pane-side [role="row"]';
  const MSG_ROW = '#main [role="row"]';
  const HEAD = '[data-testid="conversation-header"]';
  const BUBBLE = '[data-testid="msg-container"]';
  // [setting, the box whose hover reveals it, what gets blurred inside the box]
  const targets = [
    ['privacyNames', ROW, ':is([data-testid="cell-frame-title"], [data-testid="cell-frame-label"])'], // label: the community
    ['privacyNames', HEAD, '[data-testid="conversation-info-header-chat-title"]'],
    ['privacyNames', HEAD, '[data-testid="chat-subtitle"]'], // members of a group
    ['privacyPreviews', ROW, '[data-testid="cell-frame-secondary"] > :not([role="gridcell"])'],
    ['privacyPhotos', ROW, 'img:not([data-testid="cell-frame-title"] img, [data-testid="cell-frame-secondary"] img)'], // emoji are images too
    ['privacyPhotos', HEAD, '[data-testid="conversation-header-avatar"]'],
    ['privacyPhotos', MSG_ROW, `img:not(${BUBBLE} img)`],
    ['privacyPhotos', MSG_ROW, `${BUBBLE}::after`], // the avatars this script draws in the one-sided layout
    // the whole bubble, so sender names, quotes, documents and link previews are covered too
    ['privacyMessages', MSG_ROW, `${BUBBLE} > div:first-of-type > *`],
    ['privacyMedia', MSG_ROW, `${BUBBLE} :is(img, video, canvas):not([data-testid="selectable-text"] *)`],
    ['privacyMedia', '[data-testid="media-hub-modal"] [role="gridcell"]', ':is(img, video, canvas, [data-testid="media-canvas"])'],
  ].filter(([key]) => s[key]);
  if (!targets.length) return '';
  // plain selectors, not one :is() list, whose specificity would beat the hover rule below
  const css = [
    `${targets.map(([, box, t]) => `html[data-wr-private] ${box} ${t}`).join(',\n')} { filter: blur(${s.privacyAmount}px) !important; }`,
  ];
  if (s.privacyHover) {
    css.push(`${targets.map(([, box, t]) => `html[data-wr-private="on"] ${box}:hover ${t}`).join(',\n')} { filter: none !important; }`);
  }
  return css.join('\n');
}

// fall back to the top bar when the chosen anchor is hidden or moved by another option
const effectiveArchiveMode = (s) => {
  if (s.archiveMode === 'filters' && s.filterMode === 'hidden') return 'title';
  if (s.archiveMode === 'side' && s.navMode !== 'default') return 'title';
  return s.archiveMode;
};

// Focus mode: the open chat alone. The list keeps its height and rows, so switching chats still works.
function focusCss() {
  const F = 'html[data-wr-focus][data-wr-ui~="chat"]:not([data-wr-ui~="drawer"])';
  return `
${F} :is(${LIST_SEL}, ${DRAWER_LEFT}) { flex: 0 0 0 !important; width: 0 !important; min-width: 0 !important; overflow: hidden !important; visibility: hidden !important; }
${F} ${LIST_SEL} [data-testid="icon-unread-count"], ${F} header[data-wr-navbar],
${F} :is(#wr-archive, #wr-quickmenu, #wr-dock, #wr-grip-list) { display: none !important; }`;
}

function buildCss(settingsNow) {
  const s = withPalette(settingsNow);
  const css = [];

  if (s.themeEnabled) css.push(themeTokens(s));

  if (s.themeEnabled && s.wallpaperDoodles <= 0) {
    // drops the masked layer instead of painting it at 0 opacity
    css.push(`#main [data-testid^="conversation-background"] { display: none !important; }`);
  }

  const fontStack =
    s.font === CUSTOM_FONT
      ? s.fontCustom.trim() && stackFor(s.fontCustom.trim().replace(/["\\;{}<>]/g, ''))
      : s.font;
  if (fontStack) {
    css.push(`
html body,
#app *:not(code):not(pre):not(code *):not(pre *) {
font-family: ${fontStack} !important;
}`);
  }

  css.push(bubbleCss(s));

  if (s.compactMessages) {
    // WA puts 12px after the last message of a group and 2px between grouped ones.
    // Rows are wrapped individually (no sibling combinators possible), so the gap
    // moves to the top of a group instead, marked by the tail on its first bubble
    // (tails stay in the DOM even when hidden by the radius option).
    css.push(`
#main [role="row"] [data-testid^="conv-msg"] { padding-bottom: 1px !important; }
#main [role="row"][data-wr-group] [data-testid^="conv-msg"] {
padding-top: 7px !important;
}`);
  }

  if (s.maxContentWidth > 0) {
    css.push(`#main [role="row"] { max-width: ${s.maxContentWidth}px; margin-inline: auto; }`);
  }

  // Sections are matched by the data-wr-nav tags set in tagNav(), never by index:
  // data-navbar-item-index shifts between accounts and WA versions.
  const nav = [
    [s.hideStatus, 'status'],
    [s.hideChannels, 'channels'],
    [s.hideCommunities, 'communities'],
    [s.hideMetaAI, 'metaai'],
  ]
    .filter(([on]) => on)
    .map(([, key]) => `[data-wr-nav="${key}"]`);
  if (nav.length) css.push(`${nav.join(',\n')} { display: none !important; }`);

  if (s.navMode !== 'default') {
    // side panels (settings, archived, new chat) and full-screen drawers keep a 64px
    // offset for the bar; without it they would leave a strip of the chat list showing
    css.push(`[data-testid="drawer-left"] { margin-left: 0 !important; }
[data-testid="drawer-fullscreen"] { left: 0 !important; width: 100% !important; }`);
  }

  if (s.navMode === 'hidden' && s.navDock) {
    css.push(`
#pane-side { padding-bottom: 64px !important; }
#wr-dock {
position: fixed; left: 10px; bottom: 10px; z-index: 400;
}
#wr-dock { transition: opacity .2s; }
${ui('drawer')} #wr-dock:not(:hover) { opacity: .35; }
#wr-dock[hidden], ${uiAny('menu', 'dialog', 'viewer')} #wr-dock { display: none !important; }`);
  }

  const NAV = 'header[data-wr-navbar]';
  if (s.navMode === 'hidden') {
    css.push(`${NAV} { display: none !important; }`);
  } else if (s.navMode === 'autohide') {
    // Taken out of the flex row so the chat list reclaims the 64px, then slid off
    // screen with a 6px hover strip. transform only, so the reveal never relayouts.
    css.push(`
${NAV} {
position: fixed !important; inset: 0 auto 0 0; z-index: 500; width: 64px;
background: var(--WDS-surface-elevated-default);
box-shadow: 8px 0 28px rgba(0, 0, 0, .4), inset -1px 0 ${alpha(s.text, 0.06)};
transform: translateX(-58px);
transition: transform .24s cubic-bezier(0.16, 1, 0.3, 1) .15s;
will-change: transform;
}
${NAV}:hover, ${NAV}:focus-within { transform: none; transition-delay: 0s; }
${NAV}::after {
content: ""; position: absolute; top: 12px; right: 0; width: 3px; height: 28px;
border-radius: 3px 0 0 3px; background: var(--WDS-accent);
opacity: 0; transition: opacity .2s;
}
${ui('unread')} ${NAV}::after { opacity: 1; }
${NAV}:hover::after { opacity: 0; }`);
  }

  const ROW = '[data-testid="chat_list_filters_row"]';
  const CHIP = `${ROW} button[aria-pressed]`;
  if (s.filterMode === 'hidden') {
    css.push(`${ROW} { display: none !important; }`);
  } else if (s.filterMode === 'compact') {
    css.push(`
${ROW} { min-height: 0 !important; padding-block: 2px 6px !important; }
${CHIP} { height: 26px !important; min-height: 0 !important; padding-inline: 10px !important; font-size: 13px !important; }`);
  } else if (s.filterMode === 'tabs') {
    css.push(`
${ROW} { gap: 2px !important; border-bottom: 1px solid ${alpha(s.text, 0.06)}; padding-bottom: 0 !important; }
${CHIP} {
border-radius: 0 !important; background: transparent !important; border-color: transparent !important;
box-shadow: inset 0 -2px transparent; color: ${alpha(s.text, 0.6)} !important;
transition: color .15s, box-shadow .2s cubic-bezier(0.16, 1, 0.3, 1);
}
${CHIP}:hover { color: ${s.text} !important; }
${CHIP}[aria-pressed="true"] { box-shadow: inset 0 -2px var(--WDS-accent) !important; color: ${s.text} !important; }`);
  }
  const hiddenChips = (s.hiddenFilters ?? []).filter((id) => /^[\w-]+$/.test(id));
  if (s.filterMode !== 'hidden' && hiddenChips.length) {
    css.push(`${hiddenChips.map((id) => `${ROW} [data-wr-chip="${id}"]`).join(',\n')} { display: none !important; }`);
  }

  if (s.popupPolish) {
    css.push(`
[role="menu"] > div {
border: 1px solid ${alpha(s.text, 0.07)} !important;
box-shadow: 0 18px 40px -8px rgba(0, 0, 0, .55), 0 2px 8px rgba(0, 0, 0, .3) !important;
}`);
  }

  css.push(archiveCss(s), quickMenuCss(s), viewerCss(s), panelsCss(s), chatListCss(s), privacyCss(s), focusCss());
  css.push(`html[data-wr-still] :is(${INFO_OPEN}, [data-testid="media-hub-modal"], header[data-wr-navbar]) { animation: none !important; transition: none !important; }`);
  // double-click reply opens the message menu for a moment; keep it invisible
  css.push('html[data-wr-quiet] :is([role="menu"], [data-wr-menu-layer]) { opacity: 0 !important; }');
  css.push('html[data-wr-kbswitch] #pane-side [role="row"] * { outline: none !important; }');

  css.push(`[data-testid="drawer-left"] { anchor-name: --wr-drawer; }
#wa-refined-panel[data-mode="docked"] { position: fixed; position-anchor: --wr-drawer; z-index: 1000;
top: anchor(top); left: anchor(left); width: anchor-size(width); height: anchor-size(height); }`);

  if (s.hideDownloadBanner) {
    // the promo banner is the only thing WA renders after the chat list inside #side
    css.push(`#side > #pane-side ~ * { display: none !important; }`);
  }

  return css.join('\n');
}

/* privacy state: on while the switch is on, idle after privacyIdle seconds without input */
let lastInput = Date.now();
let idleCheck = 0;
function syncPrivacy() {
  const root = document.documentElement;
  const limit = settings.privacyIdle * 1000;
  const quiet = Date.now() - lastInput;
  const state = limit && quiet >= limit ? 'idle' : settings.privacyBlur ? 'on' : null;
  if (state) root.setAttribute('data-wr-private', state);
  else root.removeAttribute('data-wr-private');
  clearTimeout(idleCheck);
  if (limit && state !== 'idle') idleCheck = setTimeout(syncPrivacy, limit - quiet + 50);
}
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) {
  window.addEventListener(
    type,
    () => {
      lastInput = Date.now();
      if (document.documentElement.getAttribute('data-wr-private') === 'idle') syncPrivacy();
    },
    { capture: true, passive: true },
  );
}

const styleEl = document.createElement('style');
styleEl.id = 'wa-refined';
// separate sheets: a mistake in the custom CSS cannot break the script's own rules
const chatStyleEl = document.createElement('style');
chatStyleEl.id = 'wa-refined-chat';
const customStyleEl = document.createElement('style');
customStyleEl.id = 'wa-refined-custom';

/* reduced motion */
const systemReduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const still = () => settings.motionMode === 'reduced' || (settings.motionMode === 'system' && !!systemReduced?.matches);
const animate = (el, frames, options) => (still() ? null : el.animate(frames, options));
systemReduced?.addEventListener?.('change', () => applyStyles());

/* light or dark, following WhatsApp's own theme setting */
function syncScheme() {
  const body = document.body;
  // the class arrives while WhatsApp loads, so a missing one only counts once the chat list is there
  const light = !!body && !body.classList.contains('dark') && !!document.getElementById('side');
  if (light === lightNow) return;
  lightNow = light;
  applyStyles();
  panelRoot?.refresh();
}

/* per-chat colors. WhatsApp exposes no chat id in the page, so a chat is known by its title; only a hash is stored. */
function hashText(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const ch of text) {
    const c = ch.codePointAt(0);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
let chatKey = null;
const scheme = () => (lightNow ? 'light' : 'dark');
const chatColors = () => (chatKey && settings.chatThemes[chatKey]?.[scheme()]) || null;
function applyChatTheme() {
  const own = settings.themeEnabled ? chatColors() : null;
  const css = own ? themeTokens({ ...withPalette(settings), ...own }, '#main') : '';
  if (chatStyleEl.textContent !== css) chatStyleEl.textContent = css;
}
function syncChat() {
  const title = document.querySelector('#main [data-testid="conversation-info-header-chat-title"]')?.textContent.trim();
  const key = title ? hashText(title) : null;
  if (key === chatKey) return;
  chatKey = key;
  applyChatTheme();
  panelRoot?.renderChatColors();
}

const applyStyles = () => {
  syncPrivacy(); // before the first paint, so nothing shows unblurred on load
  styleEl.textContent = buildCss(settings);
  if (customStyleEl.textContent !== settings.customCss) customStyleEl.textContent = settings.customCss;
  applyChatTheme();
  document.documentElement.toggleAttribute('data-wr-still', still());
  if (!styleEl.isConnected) document.documentElement.append(styleEl, chatStyleEl, customStyleEl);
  // microtasks: the first call happens before the rest of the script has run
  for (const sync of [syncPage, tagAllMessages, syncArchive, syncQuickMenu, syncDock, syncGrips, syncConversationAvatars]) queueMicrotask(sync);
};
applyStyles();

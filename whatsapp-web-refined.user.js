// ==UserScript==
// @name         WhatsApp Web Refined
// @namespace    https://github.com/lucasvhol
// @version      0.18.0
// @description  A refined, faster-feeling WhatsApp Web: dark theme, bubble styling, Telegram-style layout and shortcuts, better media viewer and gallery, speed menus, smoother motion, all configurable from a native-looking settings page.
// @author       lucasvhol
// @license      MIT
// @homepageURL  https://github.com/lucasvhol/whatsapp-web-refined
// @supportURL   https://github.com/lucasvhol/whatsapp-web-refined/issues
// @updateURL    https://raw.githubusercontent.com/lucasvhol/whatsapp-web-refined/main/whatsapp-web-refined.user.js
// @downloadURL  https://raw.githubusercontent.com/lucasvhol/whatsapp-web-refined/main/whatsapp-web-refined.user.js
// @icon         https://raw.githubusercontent.com/lucasvhol/whatsapp-web-refined/main/assets/icon-64.png
// @match        https://web.whatsapp.com/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

/*
 * How it hooks into WhatsApp (verified on the live client, Dec 2026)
 *
 * Theme      WA's UI reads ~200 semantic `--WDS-*` design tokens defined once at :root.
 *            Overriding them there with !important re-skins the whole app, costs no
 *            extra layout, and survives deploys because the token names are not hashed.
 * Hooks      Only stable attributes are used: ids (#app, #side, #main, #pane-side),
 *            data-testid (msg-container, conv-msg-*, tail-in/out, navbar-primary-section,
 *            conversation-background-*), data-navbar-item-index and ARIA roles.
 *            StyleX class names and keyframe names rotate per deploy, so nothing targets them.
 * Motion     Animations are classified at runtime by what their keyframes animate.
 *            The right drawer's margin animation (9 relayouts of the conversation pane
 *            per open) is held at its first frame so the pane reflows once; transform
 *            enter animations get an expo-out curve.
 * Storage    Settings live in GM storage, not localStorage, because logging out of
 *            WhatsApp Web wipes the origin's storage.
 *
 * Sidebar  The navbar is the <header> holding data-testid="navbar-primary-section"
 *          (a second header shares its testid, so it is matched by content). Its buttons
 *          still respond to .click() while hidden, which powers the Alt+1..7 shortcuts.
 * Filters  Chips are buttons #all-filter, #label_item_<n>, #new-filter, each wrapped in a
 *          <span>; the active one carries aria-pressed="true".
 * Popups   No popup produced a long frame in profiling; the work there is visual. Menu
 *          surfaces get a border and real shadow (WA's 10% shadow is invisible on dark),
 *          and the 1.01 scale overshoot in their enter keyframes is removed.
 *
 * Bubbles  The visible bubble is the first <div> inside data-testid="msg-container" (the
 *          container itself is transparent). Sent messages are the only ones whose
 *          msg-meta holds an aria-labelled status tick, which is the direction hook.
 * Viewer   data-testid="media-viewer-modal" plus a sibling thumbnail bar ([role=list]).
 *          Both are tagged with data-wr-* attributes when the viewer opens, detected
 *          through the same animationstart listener used for motion (no MutationObserver).
 * Archive  The button is a direct child of #pane-side, outside the virtualized rows, so it
 *          can be restyled or hidden safely. "Icon" mode draws our own button anchored to
 *          the filter row with CSS anchor positioning and forwards clicks to the native one,
 *          because #pane-side clips anything moved out of it.
 *
 * Panels   The main screen is a flex row: navbar, div > #side (30%), div > #main, and
 *          data-testid="drawer-right" for contact and group info. Sizes are set on those boxes;
 *          the centered info popup makes drawer-right position: fixed, since its content sits in
 *          absolutely positioned layers that follow the box.
 *
 * Page state  The stylesheet has no :has(). WhatsApp changes the DOM constantly, and every :has() on a
 *          broad selector made Chrome restyle the page on each change (45ms per frame while
 *          scrolling the chat list, against 9ms without). One observer (see "page state") tags
 *          elements with data-wr-* attributes and lists what is open in html[data-wr-ui], and the
 *          rules read those. Observer callbacks run before paint, so nothing flashes.
 *
 * Known limit: chat list rows are virtualized with a JS-computed fixed height (76px),
 * so their height cannot change from CSS. Compact mode tightens the conversation instead.
 */

(() => {
  'use strict';

  /* ───────────────────────── settings ───────────────────────── */

  const STORE_KEY = 'wa-refined-settings';

  const DEFAULTS = Object.freeze({
    themeEnabled: true,
    background: '#0f1112',
    text: '#e6e9eb',
    accent: '#21c063',
    bubbleIn: '#1b1e20',
    bubbleOut: '#163d31',
    lightBackground: '#ffffff',   // the light set is used while WhatsApp itself is in light mode
    lightText: '#111b21',
    lightAccent: '#1daa61',
    lightBubbleIn: '#ffffff',
    lightBubbleOut: '#d9fdd3',
    chatThemes: {},               // chat key (a hash of its title) -> { dark: {accent, background, bubbleOut}, light: {…} }
    customCss: '',
    shortcuts: {},                // action -> combo, only where it differs from ACTIONS; '' turns it off
    motionMode: 'system',         // system | full | reduced
    wallpaperDoodles: 3.5,        // % opacity, 0 removes the layer entirely
    font: '"Segoe UI Variable Text", system-ui, sans-serif',
    fontCustom: '',
    panelTab: 'theme',
    bubbleRadius: 12,             // 0 keeps WhatsApp's tailed bubbles
    compactMessages: true,
    maxContentWidth: 960,
    bubbleGroupCorner: true,      // smaller corner on the first bubble of a group, where the tail was
    bubbleBorderIn: 0,            // px
    bubbleBorderOut: 0,           // px
    bubbleBorderAlpha: 8,         // % of text color
    bubbleShadow: 'soft',         // none | soft | raised
    sentStyle: 'filled',          // filled | tinted | outlined
    messageFontSize: 14,          // px, WA default is 13
    bubblePadding: 0,             // extra px inside text bubbles
    metaOnHover: false,
    chatLayout: 'classic',        // classic | onesided (Telegram style, everything on the left)
    chatAvatars: true,            // avatar beside the first bubble of each group, in onesided layout
    bubbleMaxWidth: 0,            // px cap on bubble width, 0 keeps WA's 65%
    listWidth: 0,                 // px, chat list column; 0 keeps WhatsApp's 30%
    listAvatarsOnly: false,       // Telegram-style narrow list with avatars only
    listUnreadBadge: 'count',     // count | dot | off, on the avatar while the list shows avatars only
    listHidePreviews: false,      // drop the last message line: name, time and unread count only
    listAutoCompact: true,        // with previews hidden, rows rearrange when the list gets narrow
    infoLayout: 'side',           // side | center: contact and group info beside the chat or as a centered popup
    infoWidth: 0,                 // px; 0 keeps WhatsApp's width beside the chat, 600px as a popup
    infoHeight: 85,               // % of the window, popup only
    resizeGrips: true,            // drag the edge of the chat list and the info panel to resize them
    viewerBackdrop: 'blur',       // opaque | translucent | blur
    viewerImmersive: true,
    viewerTrimIcons: true,
    viewerSmoothNav: true,
    viewerStrip: 'centered',      // centered | compact | hidden | default
    videoAutoplay: true,
    videoLoopShort: true,         // loop clips up to 30 s, like GIFs
    videoRemember: true,          // keep volume and speed between videos
    videoKeys: true,              // K, J/L, M, F, < >, 0-9 while a video is open
    videoVolume: null,            // remembered state, not shown in the panel
    videoRate: 1,
    videoSpeedMenu: true,         // speed pill on videos in the viewer
    voiceSpeedMenu: true,         // speed button on voice notes opens a menu
    voiceRate: null,              // chosen voice note speed, null = WhatsApp's own
    msgAnim: 'slide',             // off | fade | slide | pop, for new messages
    chatOpenAnim: true,
    listReveal: true,             // search results and filter switches cascade in
    mediaReveal: true,            // downloaded photos sharpen in, spinners pop
    composerReveal: true,         // reply preview slides up
    dblClickReply: true,          // double-click a message to reply (Telegram)
    chatSwitchKeys: true,         // Alt+Up/Down previous/next chat
    searchKeys: true,             // Ctrl+K chat search, Ctrl+F search in chat
    fullDateTooltip: true,        // hover a message time for the full date
    hubCaptionsOnHover: true,     // Media gallery: names and details only on hover
    hubLayout: 'centered',        // 'default' | 'centered' | 'side' (compact gallery sized to the tile size)
    hubTile: 120,                 // px per thumbnail in the compact gallery (WhatsApp always shows 5 columns)
    hubDatePill: true,            // floating "which period am I in" label while scrolling
    hubTidyHeaders: true,         // single-line date headers
    archiveMode: 'title',         // default | compact | title | side | filters | hidden
    archiveShortcut: true,        // Alt+A
    titleMenuButton: true,        // + beside the WhatsApp title, opens the Refined settings panel
    hideStatus: false,
    hideChannels: true,
    hideCommunities: true,
    hideMetaAI: true,
    hideDownloadBanner: true,
    navMode: 'default',           // default | autohide | hidden
    navShortcuts: true,           // Alt+1..7
    navDock: true,                // bottom-left dock with the sections below, while the left bar is hidden
    dockChats: true,
    dockCalls: true,
    dockStatus: false,
    dockMedia: true,
    dockProfile: true,
    filterMode: 'default',        // default | compact | tabs | hidden
    hiddenFilters: [],            // chip ids, e.g. "label_item_7"
    filterShortcuts: true,        // Alt+PageUp / Alt+PageDown
    privacyBlur: false,           // blur what is picked below; Alt+B toggles it
    privacyIdle: 0,               // seconds without input before the page blurs on its own, 0 = off
    privacyHover: true,           // hovering an item reveals it
    privacyAmount: 6,             // px
    privacyNames: true,
    privacyPreviews: true,
    privacyPhotos: true,
    privacyMessages: true,
    privacyMedia: true,
    privacyShortcut: true,        // Alt+B
    popupPolish: true,
    holdLayoutAnimations: true,
    smoothEnterMotions: true,
  });

  const SHADOWS = {
    none: [],
    soft: ['0 1px 2px rgba(0, 0, 0, .3)'],
    raised: ['0 1px 2px rgba(0, 0, 0, .35)', '0 6px 16px -6px rgba(0, 0, 0, .45)'],
  };
  const CHAT_LAYOUTS = [['Classic', 'classic'], ['One side (Telegram)', 'onesided']];
  const SHADOW_OPTIONS = [['None', 'none'], ['Soft', 'soft'], ['Raised', 'raised']];
  const SENT_STYLES = [['Filled', 'filled'], ['Tinted', 'tinted'], ['Outlined', 'outlined']];
  const BACKDROPS = [['Opaque', 'opaque'], ['Translucent', 'translucent'], ['Blur', 'blur']];
  const HUB_LAYOUTS = [['Original', 'default'], ['Compact, centered', 'centered'], ['Compact, side panel', 'side']];
  const INFO_LAYOUTS = [['Side panel', 'side'], ['Centered popup', 'center']];
  // Panel size limits in px. The conversation keeps MAIN_MIN so it never collapses.
  const PANEL_LIMITS = { list: 260, info: 320, infoHeight: 300, main: 360, popupWidth: 600 };
  // Avatars-only list: its width, and the width below which dragging the list edge snaps to it.
  const AVATAR_LIST = { width: 84, snap: 200, snapCompact: 140 };
  // Without previews a row needs less room, so the list may get narrower before it snaps to avatars.
  const listMin = (s) => (s.listHidePreviews ? 180 : PANEL_LIMITS.list);
  const avatarSnap = (s) => (s.listHidePreviews ? AVATAR_LIST.snapCompact : AVATAR_LIST.snap);
  const UNREAD_BADGES = [['Count', 'count'], ['Dot', 'dot'], ['Hidden', 'off']];
  const STRIP_MODES = [['Centered', 'centered'], ['Centered, small', 'compact'], ['Original', 'default'], ['Hidden', 'hidden']];
  const LOOP_MAX_S = 30;
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const WA_VOICE_PRESETS = [1, 1.5, 2];
  const fmtRate = (r) =>
    // WA's own UI language, so the label matches its "2,0×" style in Portuguese
    new Intl.NumberFormat(document.documentElement.lang || navigator.language, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    }).format(r) + '×';
  const MSG_ANIM_OPTIONS = [['Off', 'off'], ['Fade', 'fade'], ['Slide up', 'slide'], ['Pop', 'pop']];
  const ARCHIVE_MODES = [
    ['Row', 'default'],
    ['Compact row', 'compact'],
    ['Top bar icon', 'title'],
    ['Left bar icon', 'side'],
    ['Filter bar icon', 'filters'],
    ['Hidden', 'hidden'],
  ];
  const ICON_PLACES = new Set(['title', 'side', 'filters']);
  const VIEWER_TRIM = new Set(['wds-ic-chat', 'ic-grade', 'ic-push-pin', 'ic-mood']);

  const MOTION_MODES = [['Follow the system', 'system'], ['Full', 'full'], ['Reduced', 'reduced']];
  const COLOR_KEYS = ['background', 'text', 'accent', 'bubbleIn', 'bubbleOut'];
  const lightKey = (key) => `light${key[0].toUpperCase()}${key.slice(1)}`;
  // name, background, text, accent, received, sent
  const PRESETS = {
    dark: [
      ['Refined', '#0f1112', '#e6e9eb', '#21c063', '#1b1e20', '#163d31'],
      ['Black', '#000000', '#e8eaed', '#21c063', '#16181a', '#0f3d2c'],
      ['Midnight', '#0f1626', '#e3e8f4', '#6ea8fe', '#1a2338', '#23406e'],
      ['Nord', '#2e3440', '#e5e9f0', '#88c0d0', '#3b4252', '#40607a'],
      ['Plum', '#1a1420', '#eee6f3', '#c792ea', '#271e30', '#4b2f63'],
      ['Ember', '#171210', '#f0e8e3', '#f0935a', '#251d19', '#54301e'],
    ],
    light: [
      ['Refined', '#ffffff', '#111b21', '#1daa61', '#ffffff', '#d9fdd3'],
      ['Paper', '#faf6ee', '#2b2620', '#a8672a', '#fffdf8', '#f1e0c5'],
      ['Sky', '#f5f9ff', '#14213a', '#1f6feb', '#ffffff', '#d6e7ff'],
      ['Rose', '#fff7f9', '#33171f', '#c93a68', '#ffffff', '#ffdce6'],
    ],
  };

  const NAV_MODES = [['Visible', 'default'], ['Auto hide', 'autohide'], ['Hidden', 'hidden']];
  const FILTER_MODES = [['Pills', 'default'], ['Compact pills', 'compact'], ['Tabs', 'tabs'], ['Hidden', 'hidden']];

  // WhatsApp ships its own "Roboto Variable" web font, so "default" is Roboto and there is
  // no separate Roboto option. The rest are local fonts, offered only when installed.
  const CUSTOM_FONT = '__custom__';
  const FONT_CANDIDATES = [
    ['Segoe UI Variable', 'Segoe UI Variable Text'],
    ['Segoe UI (classic)', 'Segoe UI'],
    ['Inter', 'Inter'],
    ['Inter Variable', 'Inter Variable'],
    ['IBM Plex Sans', 'IBM Plex Sans'],
    ['Source Sans 3', 'Source Sans 3'],
    ['Open Sans', 'Open Sans'],
    ['Nunito Sans', 'Nunito Sans'],
    ['Noto Sans', 'Noto Sans'],
    ['Lato', 'Lato'],
    ['Fira Sans', 'Fira Sans'],
    ['Ubuntu', 'Ubuntu'],
    ['Calibri', 'Calibri'],
    ['Verdana', 'Verdana'],
    ['Tahoma', 'Tahoma'],
    ['Georgia (serif)', 'Georgia'],
    ['Cascadia Code (mono)', 'Cascadia Code'],
    ['JetBrains Mono', 'JetBrains Mono'],
  ];
  const stackFor = (family) => `"${family}", system-ui, sans-serif`;

  // Local font detection: text set in "<font>, <fallback>" measures differently from the
  // bare fallback only if <font> exists. Two fallbacks rule out a coincidental match.
  let installedFonts = null;
  function detectFonts() {
    if (installedFonts) return installedFonts;
    const ctx = document.createElement('canvas').getContext('2d');
    const sample = 'mmmmmmmmmmlli WQ@#%&0123456789';
    const width = (font) => ((ctx.font = `32px ${font}`), ctx.measureText(sample).width);
    const base = ['monospace', 'serif'].map((f) => [f, width(f)]);
    installedFonts = FONT_CANDIDATES.filter(([, family]) => base.some(([f, w]) => width(`"${family}", ${f}`) !== w));
    return installedFonts;
  }
  function fontOptions() {
    const opts = [['Default (Roboto)', '']];
    for (const [name, family] of detectFonts()) opts.push([name, stackFor(family)]);
    // keep a saved font that is no longer detected selectable instead of silently dropping it
    if (settings.font && settings.font !== CUSTOM_FONT && !opts.some(([, v]) => v === settings.font)) {
      opts.push([settings.font.split(',')[0].replace(/"/g, '') + ' (saved)', settings.font]);
    }
    opts.push(['Custom…', CUSTOM_FONT]);
    return opts;
  }

  const load = () => {
    try {
      const raw = GM_getValue(STORE_KEY, null);
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      const merged = { ...DEFAULTS, ...(parsed ?? {}) };
      if (merged.archiveMode === 'icon') merged.archiveMode = 'title'; // 0.4.0 value
      if (!['theme', 'chat', 'sidebar', 'list', 'viewer', 'motion', 'privacy', 'more'].includes(merged.panelTab)) merged.panelTab = 'theme';
      if (/^"Roboto Variable"/.test(merged.font)) merged.font = ''; // 0.5 "Roboto" was WA's own font
      if (merged.font === '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif') merged.font = DEFAULTS.font;
      return merged;
    } catch {
      return { ...DEFAULTS };
    }
  };
  const save = (s) => GM_setValue(STORE_KEY, JSON.stringify(s));

  let settings = load();

  /* ───────────────────────── color utils ───────────────────────── */

  const hexToRgb = (hex) => {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => v + (hexToRgb(b)[i] - v) * t));
  const alpha = (hex, a) => `rgba(${hexToRgb(hex).join(', ')}, ${a})`;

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

  /* ───────────────────────── motion ───────────────────────── */

  const LAYOUT_PROP =
    /^(width|height|min-|max-|top|left|right|bottom|inset|margin|padding|flex|grid-template|border-width|font-size|line-height|gap)/;
  const NON_PROPS = new Set(['offset', 'easing', 'composite', 'computedOffset']);
  const IDENTITY =
    /^(none|translate\(0px\)|translate\(0px, 0px\)|translateY\(0px\)|translateX\(0px\)|matrix\(1, 0, 0, 1, 0, 0\))(\s*scale\(1\))?$/;
  const ENTER_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';
  const ENTER_MS = 260;
  const ENTER_MAX_SOURCE_MS = 400;

  const stats = { held: 0, snapped: 0, retimed: 0 };
  const kfCache = new Map();
  const kebab = (p) => p.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

  function classify(anim) {
    const hit = kfCache.get(anim.animationName);
    if (hit) return hit;
    const frames = anim.effect.getKeyframes();
    const props = new Set(frames.flatMap((f) => Object.keys(f)).filter((p) => !NON_PROPS.has(p)).map(kebab));
    const last = frames.at(-1) ?? {};
    const compositorOnly = props.size > 0 && [...props].every((p) => p === 'transform' || p === 'opacity');
    const endsAtRest = !('transform' in last) || IDENTITY.test(String(last.transform).trim());
    const result = {
      layout: [...props].some((p) => LAYOUT_PROP.test(p)),
      enter: compositorOnly && props.has('transform') && endsAtRest,
    };
    kfCache.set(anim.animationName, result);
    return result;
  }

  document.addEventListener(
    'animationstart',
    (e) => {
      onViewerAnimation();
      // Never touch animations inside messages (stickers, media placeholders, reactions):
      // their timing is part of how WA reveals content, and this script only meant to
      // smooth panels, drawers and menus.
      if (e.target.closest?.('#main [role="row"]')) return;
      for (const anim of e.target.getAnimations()) {
        if (!(anim instanceof CSSAnimation) || anim.animationName !== e.animationName) continue;
        const kind = classify(anim);
        if (still()) {
          if ((kind.layout || kind.enter) && anim.effect.getComputedTiming().iterations === 1) anim.finish();
          continue;
        }
        if (kind.layout && settings.holdLayoutAnimations) {
          // only one-shot animations: holding a looping one would freeze it on its first frame
          if (anim.effect.getComputedTiming().iterations !== 1) continue;
          anim.effect.updateTiming({ easing: 'step-end' });
          stats.held++;
        } else if (kind.enter && settings.smoothEnterMotions) {
          const timing = anim.effect.getComputedTiming();
          if (timing.iterations !== 1 || timing.duration > ENTER_MAX_SOURCE_MS) continue;
          let frames = anim.effect.getKeyframes().map(({ computedOffset, ...f }) => ({ ...f, easing: 'linear' }));
          // drop mid keyframes (WA's menus overshoot to scale 1.01 at 50%, which reads as a wobble)
          if (settings.popupPolish && frames.length > 2) frames = [frames[0], frames.at(-1)];
          anim.effect.setKeyframes(frames);
          anim.effect.updateTiming({ easing: ENTER_EASING, duration: ENTER_MS });
          stats.retimed++;
        }
      }
    },
    true,
  );

  /* ───────────────────────── media viewer ───────────────────────── */

  let viewer = null;          // the tagged modal, while open
  let idleTimer = 0;

  function tagViewer() {
    const modal = document.querySelector('[data-testid="media-viewer-modal"]');
    if (!modal) return null;
    modal.setAttribute('data-wr-viewer', '');
    // header icon bar: tag the buttons to trim by icon name (language independent)
    const bar = modal.firstElementChild?.lastElementChild?.firstElementChild;
    for (const item of bar?.children ?? []) {
      const name = item.querySelector('svg title')?.textContent;
      item.toggleAttribute('data-wr-trim', VIEWER_TRIM.has(name));
    }
    // the thumbnail strip is a sibling subtree of the modal; tag its outermost box
    let anc = modal.parentElement;
    for (let i = 0; i < 5 && anc && !anc.querySelector('[role="list"]'); i++) anc = anc.parentElement;
    const strip = anc?.querySelector('[role="list"]');
    let box = strip;
    while (box?.parentElement && !box.parentElement.contains(modal)) box = box.parentElement;
    box?.setAttribute('data-wr-strip-bar', '');
    return modal;
  }

  // Called for every animationstart: cheap lookup, tags the viewer while it is open.
  function onViewerAnimation() {
    const modal = tagViewer();
    if (!modal) {
      if (viewer) closeViewer();
    } else if (!viewer) {
      openViewer(modal);
    }
    return false;
  }

  // WA swaps photos by mounting a new media-zoomable (~40ms after the key press) with no
  // transition at all. After a navigation intent, wait for that new node and animate it.
  function animateNextMedia(dir) {
    if (!settings.viewerSmoothNav) return;
    const before = document.querySelector('[data-testid="media-zoomable"]');
    const t0 = performance.now();
    const tick = () => {
      const now = document.querySelector('[data-testid="media-zoomable"]');
      if (now && now !== before) {
        animate(
          now,
          [
            { opacity: 0, transform: `translateX(${dir * 32}px) scale(.985)` },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 260, easing: ENTER_EASING },
        );
      } else if (performance.now() - t0 < 700) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }

  function wake() {
    document.documentElement.removeAttribute('data-wr-idle');
    clearTimeout(idleTimer);
    if (viewer && settings.viewerImmersive) {
      idleTimer = setTimeout(() => viewer && document.documentElement.setAttribute('data-wr-idle', ''), 1800);
    }
  }

  function openViewer(modal) {
    viewer = modal;
    document.addEventListener('pointermove', wake, { passive: true });
    wake();
    // the thumbnail strip mounts after the modal's own animation; tag it once it exists
    for (const ms of [250, 900]) setTimeout(() => viewer && (tagViewer(), centerStrip(false)), ms);
  }

  function closeViewer() {
    viewer = null;
    clearTimeout(idleTimer);
    document.removeEventListener('pointermove', wake);
    document.documentElement.removeAttribute('data-wr-idle');
  }

  // direction for the slide: arrow keys and the prev/next buttons (1st and 3rd child of the body)
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!viewer) return;
      if (!viewer.isConnected) return closeViewer();
      const body = viewer.children[1];
      if (body?.children[0]?.contains(e.target)) animateNextMedia(-1);
      else if (body?.children[2]?.contains(e.target)) animateNextMedia(1);
      else if (e.target.closest?.('[data-wr-strip-bar] [role="listitem"]')) animateNextMedia(0);
      else return;
      recenter();
    },
    true,
  );

  // Keep the current thumbnail in the middle of the strip; the current one is the list
  // item with tabindex="0" (WA's roving focus). Runs after WA's own scroll settles.
  function centerStrip(smooth = true) {
    if (!viewer || !['centered', 'compact'].includes(settings.viewerStrip)) return;
    const list = document.querySelector('[data-wr-strip-bar] [role="list"]');
    const item = list?.querySelector('[role="listitem"][tabindex="0"]');
    if (!item) return;
    // rects, not offsetLeft: the list is not the items' offsetParent
    const lr = list.getBoundingClientRect();
    const ir = item.getBoundingClientRect();
    const left = list.scrollLeft + (ir.left - lr.left) + ir.width / 2 - list.clientWidth / 2;
    list.scrollTo({ left, behavior: smooth && !still() ? 'smooth' : 'instant' });
  }
  const recenter = () => setTimeout(() => centerStrip(), 120);

  /* video: autoplay, loop short clips, remembered volume and speed, YouTube-style keys */
  const inViewer = (el) => !!el?.closest?.('[data-testid="media-viewer-modal"]');
  const viewerVideo = () => document.querySelector('[data-testid="media-viewer-modal"] video');
  let applyingVideo = false;

  document.addEventListener(
    'loadedmetadata',
    (e) => {
      const v = e.target;
      if (v.tagName !== 'VIDEO' || !inViewer(v)) return;
      applyingVideo = true;
      if (settings.videoRemember) {
        if (typeof settings.videoVolume === 'number') v.volume = settings.videoVolume;
        if (settings.videoRate) v.defaultPlaybackRate = v.playbackRate = settings.videoRate;
      }
      v.loop = settings.videoLoopShort && v.duration > 0 && v.duration <= LOOP_MAX_S;
      applyingVideo = false;
      if (settings.videoAutoplay && v.paused) v.play().catch(() => {});
    },
    true,
  );

  let videoSaveTimer = 0;
  const rememberVideo = (e) => {
    const v = e.target;
    if (applyingVideo || v.tagName !== 'VIDEO' || !inViewer(v) || !settings.videoRemember) return;
    settings = { ...settings, videoVolume: v.muted ? settings.videoVolume : v.volume, videoRate: v.playbackRate };
    clearTimeout(videoSaveTimer);
    videoSaveTimer = setTimeout(() => save(settings), 500);
  };
  document.addEventListener('volumechange', rememberVideo, true);
  document.addEventListener('ratechange', rememberVideo, true);

  let toastEl = null;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'wr-toast';
      toastEl.style.cssText =
        'position:fixed;left:50%;top:50%;z-index:2147483646;transform:translate(-50%,-50%);padding:10px 16px;' +
        'border-radius:12px;background:rgba(0,0,0,.62);color:#fff;font:600 15px/1 "Segoe UI Variable Text",system-ui,sans-serif;' +
        'pointer-events:none;transition:opacity .25s;opacity:0';
    }
    if (toastEl.parentNode !== document.body) document.body.append(toastEl);
    toastEl.textContent = text;
    toastEl.style.opacity = '1';
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => (toastEl.style.opacity = '0'), 700);
  }

  const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  function videoKey(e) {
    if (!settings.videoKeys || e.ctrlKey || e.metaKey || e.altKey) return false;
    const v = viewerVideo();
    if (!v || e.target?.isContentEditable || /INPUT|TEXTAREA/.test(e.target?.tagName ?? '')) return false;
    const k = e.key;
    if (k === 'k' || k === 'K') {
      v.paused ? v.play().catch(() => {}) : v.pause();
      toast(v.paused ? 'Paused' : 'Playing');
    } else if (k === 'j' || k === 'J' || k === 'l' || k === 'L') {
      const step = (e.shiftKey ? 10 : 5) * (k.toLowerCase() === 'j' ? -1 : 1);
      v.currentTime = Math.min(Math.max(0, v.currentTime + step), v.duration || 0);
      toast(`${step > 0 ? '+' : ''}${step}s`);
    } else if (k === 'm' || k === 'M') {
      v.muted = !v.muted;
      toast(v.muted ? 'Muted' : `Volume ${Math.round(v.volume * 100)}%`);
    } else if (k === 'f' || k === 'F') {
      document.fullscreenElement ? document.exitFullscreen() : v.requestFullscreen?.();
    } else if (k === '<' || k === '>' || k === ',' && e.shiftKey || k === '.' && e.shiftKey) {
      const up = k === '>' || k === '.';
      const i = RATES.findIndex((r) => r >= v.playbackRate - 0.001);
      v.defaultPlaybackRate = v.playbackRate = RATES[Math.min(Math.max(0, (i < 0 ? 3 : i) + (up ? 1 : -1)), RATES.length - 1)];
      toast(`${v.playbackRate}×`);
    } else if (/^[0-9]$/.test(k) && v.duration) {
      v.currentTime = (v.duration * Number(k)) / 10;
      toast(`${Number(k) * 10}%`);
    } else if (k === 'ArrowUp' || k === 'ArrowDown') {
      v.volume = Math.min(1, Math.max(0, v.volume + (k === 'ArrowUp' ? 0.05 : -0.05)));
      v.muted = false;
      toast(`Volume ${Math.round(v.volume * 100)}%`);
    } else {
      return false;
    }
    return true;
  }

  function viewerKey(e) {
    if (!viewer) return false;
    if (!viewer.isConnected) {
      closeViewer();
      return false;
    }
    wake();
    if (videoKey(e)) return true;
    if (e.key === 'ArrowLeft') {
      animateNextMedia(-1);
      recenter();
    } else if (e.key === 'ArrowRight') {
      animateNextMedia(1);
      recenter();
    }
    else if ((e.key === 'Home' || e.key === 'End') && settings.viewerSmoothNav) {
      const items = document.querySelectorAll('[data-wr-strip-bar] [role="listitem"]');
      const item = e.key === 'Home' ? items[0] : items[items.length - 1];
      if (!item) return false;
      animateNextMedia(e.key === 'Home' ? -1 : 1);
      (item.querySelector('[role="button"], button, img') ?? item).click();
      recenter();
      return true;
    }
    return false;
  }

  /* ───────────────────────── media gallery date pill ───────────────────────── */

  // The gallery is virtualized: only rows near the viewport exist, each absolutely placed with translateY.
  // Header rows (date header + 5 tiles) are remembered by their offset so the pill still knows the period
  // after its header has been scrolled out and removed. The cache resets when the width (and so the math) changes.
  let hubPill = null;
  let hubPillTimer = 0;
  const hubCache = new WeakMap();

  function hubLabel(grid, y) {
    let cache = hubCache.get(grid);
    if (!cache || cache.width !== grid.clientWidth) {
      cache = { width: grid.clientWidth, heads: new Map() };
      hubCache.set(grid, cache);
    }
    for (const row of grid.children) {
      if (row.childElementCount !== 2) continue;
      const head = row.firstElementChild;
      if (head.querySelector('[role="gridcell"]')) continue;
      const top = parseFloat(/translateY\(([-\d.]+)px\)/.exec(row.style.transform)?.[1]);
      if (!Number.isFinite(top)) continue;
      const text = [...head.children].map((e) => e.textContent.trim()).filter(Boolean).join(' · ');
      if (text) cache.heads.set(top, { text, height: head.offsetHeight });
    }
    let best = -Infinity;
    let label = '';
    // only once the header itself has left the view, otherwise the pill repeats what is on screen
    for (const [top, { text, height }] of cache.heads) {
      if (top + height <= y && top > best) { best = top; label = text; }
    }
    return label;
  }

  function hubPillHost() {
    if (!hubPill) {
      hubPill = document.createElement('div');
      hubPill.id = 'wr-hubpill';
      hubPill.attachShadow({ mode: 'open' }).innerHTML = `<style>
span { display: block; padding: 6px 14px; border-radius: 999px; white-space: nowrap;
  background: var(--WDS-surface-elevated-emphasized, #242626); color: var(--WDS-content-default, #e6e9eb);
  font: 600 13px/1.2 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
  box-shadow: 0 8px 22px -6px rgba(0,0,0,.55), 0 0 0 1px var(--WDS-lines-outline-deemphasized, rgba(255,255,255,.07)); }
</style><span></span>`;
    }
    if (hubPill.parentNode !== document.body) document.body.append(hubPill);
    return hubPill;
  }

  document.addEventListener('scroll', (e) => {
    if (!settings.hubDatePill) return;
    const sc = e.target;
    if (!(sc instanceof Element) || !sc.closest('[data-testid="media-hub-modal"]')) return;
    const grid = sc.querySelector('[role="grid"]');
    if (!grid || !document.body) return;
    const offset = grid.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    const label = hubLabel(grid, sc.scrollTop - offset);
    const pill = hubPillHost();
    const bar = sc.closest('[data-testid="popup-contents"]')?.firstElementChild;
    pill.style.setProperty('--wr-hubpill-top', `${(bar?.offsetHeight ?? 64) + 12}px`);
    clearTimeout(hubPillTimer);
    if (!label) { pill.removeAttribute('data-on'); return; }
    const span = pill.shadowRoot.querySelector('span');
    if (span.textContent !== label) span.textContent = label;
    pill.setAttribute('data-on', '');
    hubPillTimer = setTimeout(() => pill.removeAttribute('data-on'), 1300);
  }, { capture: true, passive: true });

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

  /* ───────────────────────── quick menu ───────────────────────── */

  const PLUS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>';
  let quickHost = null;

  // only shown on the chat list, which is the one place this header (and its title) exists
  const chatListTitle = () => document.querySelector(`${TITLE_HDR} [data-testid="drawer-title-body"]`);
  const panelVisible = () => panelRoot?.querySelector('.panel')?.hidden === false;

  function ensureQuickHost() {
    if (quickHost) return quickHost;
    quickHost = document.createElement('div');
    quickHost.id = 'wr-quickmenu';
    quickHost.hidden = true;
    const root = quickHost.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
button { all: unset; cursor: pointer; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%;
  color: var(--WDS-content-deemphasized, rgba(230,233,235,.6)); transition: background .15s, color .15s; }
button:hover, button:focus-visible, button[aria-expanded="true"] {
  background: var(--WDS-surface-highlight, rgba(255,255,255,.06)); color: var(--WDS-content-default, #e6e9eb); }
svg { width: 20px; height: 20px; fill: currentColor; transition: transform .2s cubic-bezier(0.16, 1, 0.3, 1); }
button[aria-expanded="true"] svg { transform: rotate(45deg); }
</style><button type="button" aria-haspopup="dialog" aria-expanded="false" title="WhatsApp Refined (Alt+Shift+W)" aria-label="WhatsApp Refined">${PLUS_SVG}</button>`;
    root.querySelector('button').addEventListener('click', () => {
      togglePanel();
      syncQuickMenu();
    });
    return quickHost;
  }

  function syncQuickMenu() {
    if (!settings.titleMenuButton) {
      if (quickHost) quickHost.hidden = true;
      return;
    }
    // after <body> in tree order, like the archive icon, or the anchor is ignored
    if (!document.body) return;
    const host = ensureQuickHost();
    if (host.parentNode !== document.body) document.body.append(host);
    host.hidden = !chatListTitle();
    const btn = host.shadowRoot.querySelector('button');
    btn.title = `WhatsApp Refined (${keyLabel('panel')})`;
    const open = String(panelVisible());
    if (btn.ariaExpanded !== open) btn.ariaExpanded = open;
  }
  setInterval(syncQuickMenu, 1500);
  // the panel also closes from its own buttons, Escape and Alt+Shift+W
  document.addEventListener('click', () => setTimeout(syncQuickMenu, 50), true);
  document.addEventListener('keydown', (e) => (e.key === 'Escape' || e.altKey || e.ctrlKey) && setTimeout(syncQuickMenu, 50), true);

  document.addEventListener(
    'transitionrun',
    (e) => {
      if (!settings.holdLayoutAnimations || !LAYOUT_PROP.test(e.propertyName)) return;
      if (e.target.closest?.('#main [role="row"]')) return;
      for (const anim of e.target.getAnimations()) {
        if (anim instanceof CSSTransition && anim.transitionProperty === e.propertyName) {
          anim.finish();
          stats.snapped++;
        }
      }
    },
    true,
  );

  /* ───────────────────────── settings panel ───────────────────────── */

  // Each field lives in a tab and a group; `when` hides rows that do nothing in the
  // current configuration, which is most of what kept the old single list so long.
  const TABS = [
    ['theme', 'Theme'],
    ['chat', 'Chat'],
    ['sidebar', 'Sidebar'],
    ['list', 'List'],
    ['viewer', 'Viewer'],
    ['motion', 'Motion'],
    ['privacy', 'Privacy'],
    ['more', 'More'],
  ];

  const anyBorder = (s) => s.bubbleBorderIn > 0 || s.bubbleBorderOut > 0;
  const privacyOn = (s) => s.privacyBlur || s.privacyIdle > 0;
  const darkColors = (s) => s.themeEnabled && !lightNow;
  const lightColors = (s) => s.themeEnabled && lightNow;
  const dockOn = (s) => s.navMode === 'hidden' && s.navDock;

  const FIELDS = [
    { tab: 'theme', group: 'Colors' },
    { key: 'themeEnabled', label: 'Refined theme', hint: 'Light or dark follows the theme in WhatsApp\u2019s own settings, and each keeps its own colors', type: 'checkbox' },
    { dynamic: 'presets', search: 'theme presets', when: (s) => s.themeEnabled },
    { key: 'background', label: 'Background', type: 'color', when: darkColors },
    { key: 'text', label: 'Text', type: 'color', when: darkColors },
    { key: 'accent', label: 'Accent', type: 'color', when: darkColors },
    { key: 'bubbleIn', label: 'Received messages', type: 'color', when: darkColors },
    { key: 'bubbleOut', label: 'Sent messages', type: 'color', when: darkColors },
    { key: 'lightBackground', label: 'Background', type: 'color', when: lightColors },
    { key: 'lightText', label: 'Text', type: 'color', when: lightColors },
    { key: 'lightAccent', label: 'Accent', type: 'color', when: lightColors },
    { key: 'lightBubbleIn', label: 'Received messages', type: 'color', when: lightColors },
    { key: 'lightBubbleOut', label: 'Sent messages', type: 'color', when: lightColors },
    { key: 'wallpaperDoodles', label: 'Wallpaper pattern', hint: 'The doodles behind the chat', type: 'range', min: 0, max: 12, step: 0.5, unit: '%', zero: 'Off', when: (s) => s.themeEnabled },
    { tab: 'theme', group: 'This chat' },
    { dynamic: 'chatcolors', search: 'this chat own colors accent wallpaper', when: (s) => s.themeEnabled },
    { tab: 'theme', group: 'Typography' },
    { key: 'font', label: 'Font', type: 'select', options: () => fontOptions() },
    { key: 'fontCustom', label: 'Font name', type: 'text', placeholder: 'e.g. Inter', sub: true, when: (s) => s.font === CUSTOM_FONT },
    { key: 'messageFontSize', label: 'Message text size', type: 'range', min: 12, max: 18, step: 0.5, unit: 'px' },

    { tab: 'chat', group: 'Bubbles' },
    { key: 'bubbleRadius', label: 'Corner radius', type: 'range', min: 0, max: 22, step: 1, unit: 'px', zero: 'WhatsApp tails' },
    { key: 'bubbleGroupCorner', label: 'Sharper corner on the first message', hint: 'Marks where a group of messages starts', type: 'checkbox', when: (s) => s.bubbleRadius > 0 },
    { key: 'sentStyle', label: 'Sent message style', type: 'select', options: SENT_STYLES },
    { key: 'bubbleShadow', label: 'Shadow', type: 'select', options: SHADOW_OPTIONS },
    { key: 'bubbleBorderIn', label: 'Received border', type: 'range', min: 0, max: 3, step: 0.5, unit: 'px', zero: 'None' },
    { key: 'bubbleBorderOut', label: 'Sent border', type: 'range', min: 0, max: 3, step: 0.5, unit: 'px', zero: 'None' },
    { key: 'bubbleBorderAlpha', label: 'Border opacity', type: 'range', min: 2, max: 40, step: 1, unit: '%', when: anyBorder },
    { key: 'bubblePadding', label: 'Extra inner padding', type: 'range', min: 0, max: 8, step: 1, unit: 'px', zero: 'None' },
    { key: 'metaOnHover', label: 'Show the time only on hover', type: 'checkbox' },
    { tab: 'chat', group: 'Conversation' },
    { key: 'chatLayout', label: 'Message layout', type: 'select', options: CHAT_LAYOUTS },
    { key: 'chatAvatars', label: 'Avatars beside messages', type: 'checkbox', sub: true, when: (s) => s.chatLayout === 'onesided' },
    { key: 'compactMessages', label: 'Tighter message spacing', type: 'checkbox' },
    { key: 'bubbleMaxWidth', label: 'Bubble width limit', type: 'range', min: 0, max: 900, step: 20, unit: 'px', zero: 'Default' },
    { key: 'maxContentWidth', label: 'Conversation width', hint: 'Centers the messages on wide windows', type: 'range', min: 0, max: 1600, step: 40, unit: 'px', zero: 'Full' },
    { tab: 'chat', group: 'Contact and group info' },
    { key: 'infoLayout', label: 'Open as', type: 'select', options: INFO_LAYOUTS },
    { key: 'infoWidth', label: 'Width', type: 'range', min: 0, max: 1400, step: 10, unit: 'px', zero: 'Default' },
    { key: 'infoHeight', label: 'Height', hint: 'Share of the window', type: 'range', min: 40, max: 100, step: 1, unit: '%', when: (s) => s.infoLayout === 'center' },
    { tab: 'chat', group: 'Motion' },
    { key: 'msgAnim', label: 'New message animation', type: 'select', options: MSG_ANIM_OPTIONS },
    { key: 'chatOpenAnim', label: 'Fade in when switching chats', type: 'checkbox' },
    { key: 'composerReveal', label: 'Animate the reply preview', type: 'checkbox' },
    { tab: 'chat', group: 'Voice notes' },
    { key: 'voiceSpeedMenu', label: 'Speed menu', hint: 'Pick 0.5× to 3×, remembered between notes', type: 'checkbox' },
    { tab: 'chat', group: 'Shortcuts' },
    { key: 'dblClickReply', label: 'Double-click a message to reply', type: 'checkbox' },
    { key: 'chatSwitchKeys', label: 'Switch chats', hint: () => `${keyLabel('prevChat')} and ${keyLabel('nextChat')}`, type: 'checkbox' },
    { key: 'searchKeys', label: 'Search shortcuts', hint: () => `${keyLabel('searchChats')} searches chats, ${keyLabel('searchInChat')} the open chat`, type: 'checkbox' },
    { key: 'fullDateTooltip', label: 'Full date on message times', hint: 'Shown when you hover the time', type: 'checkbox' },

    { tab: 'sidebar', group: 'Left bar' },
    { key: 'navMode', label: 'Left bar', hint: 'Auto hide reveals it at the screen edge', type: 'select', options: NAV_MODES },
    { key: 'navDock', label: 'Show a dock in its place', type: 'checkbox', sub: true, when: (s) => s.navMode === 'hidden' },
    { key: 'dockChats', label: 'Chats', type: 'checkbox', sub: true, when: dockOn },
    { key: 'dockCalls', label: 'Calls', type: 'checkbox', sub: true, when: dockOn },
    { key: 'dockStatus', label: 'Status', type: 'checkbox', sub: true, when: dockOn },
    { key: 'dockMedia', label: 'Media', type: 'checkbox', sub: true, when: dockOn },
    { key: 'dockProfile', label: 'Profile and settings', type: 'checkbox', sub: true, when: dockOn },
    { key: 'navShortcuts', label: 'Section shortcuts', hint: 'Alt + 1 to 7', type: 'checkbox' },
    { tab: 'sidebar', group: 'Hide sections' },
    { key: 'hideStatus', label: 'Status', type: 'checkbox' },
    { key: 'hideChannels', label: 'Channels', type: 'checkbox' },
    { key: 'hideCommunities', label: 'Communities', type: 'checkbox' },
    { key: 'hideMetaAI', label: 'Meta AI', type: 'checkbox' },
    { key: 'hideDownloadBanner', label: 'Download app banner', type: 'checkbox' },

    { tab: 'list', group: 'Chat list' },
    { key: 'listWidth', label: 'Width', type: 'range', min: 0, max: 1200, step: 10, unit: 'px', zero: 'Default', when: (s) => !s.listAvatarsOnly },
    { key: 'listAvatarsOnly', label: 'Avatars only', hint: 'Like Telegram. Dragging the list edge far left does the same', type: 'checkbox' },
    { key: 'listUnreadBadge', label: 'Unread badge', type: 'select', options: UNREAD_BADGES, sub: true, when: (s) => s.listAvatarsOnly },
    { key: 'listHidePreviews', label: 'Hide message previews', hint: 'Keeps the name, time and unread count, and lets the list get narrower', type: 'checkbox' },
    { key: 'listAutoCompact', label: 'Adapt rows to narrow widths', hint: 'The time moves under the name when space runs out', type: 'checkbox', sub: true, when: (s) => s.listHidePreviews && !s.listAvatarsOnly },
    { key: 'resizeGrips', label: 'Resize by dragging edges', hint: 'Chat list and info panel. Double-click an edge to reset', type: 'checkbox' },
    { tab: 'list', group: 'Filter chips' },
    { key: 'filterMode', label: 'Chip style', type: 'select', options: FILTER_MODES },
    { dynamic: 'chips', when: (s) => s.filterMode !== 'hidden' },
    { key: 'filterShortcuts', label: 'Cycle filters', hint: () => `${keyLabel('prevFilter')} and ${keyLabel('nextFilter')}`, type: 'checkbox' },
    { tab: 'list', group: 'Archive' },
    { key: 'archiveMode', label: 'Archived chats button', type: 'select', options: ARCHIVE_MODES },
    { key: 'archiveShortcut', label: 'Shortcut for archived chats', hint: () => keyLabel('archive'), type: 'checkbox' },
    { tab: 'list', group: 'Top bar' },
    { key: 'titleMenuButton', label: 'Settings button beside the title', hint: 'A + that opens this panel', type: 'checkbox' },

    { tab: 'viewer', group: 'Media viewer' },
    { key: 'viewerBackdrop', label: 'Backdrop', type: 'select', options: BACKDROPS },
    { key: 'viewerImmersive', label: 'Hide controls when idle', type: 'checkbox' },
    { key: 'viewerTrimIcons', label: 'Trim the toolbar', hint: 'Hides react, pin, star and go to chat', type: 'checkbox' },
    { key: 'viewerSmoothNav', label: 'Slide between photos', hint: 'Home and End jump to the first and last', type: 'checkbox' },
    { key: 'viewerStrip', label: 'Thumbnail strip', type: 'select', options: STRIP_MODES },
    { tab: 'viewer', group: 'Video' },
    { key: 'videoAutoplay', label: 'Play when opened', type: 'checkbox' },
    { key: 'videoLoopShort', label: 'Loop short clips', hint: 'Up to 30 seconds, like GIFs', type: 'checkbox' },
    { key: 'videoRemember', label: 'Remember volume and speed', type: 'checkbox' },
    { key: 'videoKeys', label: 'Keyboard controls', hint: 'K play, J and L seek, M mute, F fullscreen, < and > speed, 0 to 9 jump, \u2191 \u2193 volume', type: 'checkbox' },
    { key: 'videoSpeedMenu', label: 'Speed button', type: 'checkbox' },
    { tab: 'viewer', group: 'Media gallery' },
    { key: 'hubLayout', label: 'Layout', hint: 'Compact fits more media on screen', type: 'select', options: HUB_LAYOUTS },
    { key: 'hubTile', label: 'Thumbnail size', type: 'range', min: 80, max: 240, step: 10, unit: 'px', sub: true, when: (s) => s.hubLayout !== 'default' },
    { key: 'hubDatePill', label: 'Floating date while scrolling', type: 'checkbox' },
    { key: 'hubTidyHeaders', label: 'Single-line date headers', type: 'checkbox' },
    { key: 'hubCaptionsOnHover', label: 'Captions on hover only', type: 'checkbox' },

    { tab: 'motion', group: 'Interface' },
    { key: 'motionMode', label: 'Motion', hint: 'Reduced turns off this script\u2019s animations and skips WhatsApp\u2019s panel animations', type: 'select', options: MOTION_MODES },
    { key: 'listReveal', label: 'Cascade list changes', hint: 'Search results and filter switches', type: 'checkbox' },
    { key: 'mediaReveal', label: 'Sharpen photos as they load', type: 'checkbox' },
    { tab: 'motion', group: 'Performance' },
    { key: 'popupPolish', label: 'Polished popups', hint: 'Border, real shadow and no wobble', type: 'checkbox' },
    { key: 'holdLayoutAnimations', label: 'Faster drawer opening', hint: 'One layout pass instead of nine', type: 'checkbox' },
    { key: 'smoothEnterMotions', label: 'Smoother enter animations', type: 'checkbox' },
    { dynamic: 'stats' },

    { tab: 'privacy', group: 'Privacy blur' },
    { key: 'privacyBlur', label: 'Blur the page', hint: 'For screen sharing or working in public', type: 'checkbox' },
    { key: 'privacyIdle', label: 'Blur when idle', hint: 'After this long without mouse or keyboard input', type: 'range', min: 0, max: 600, step: 15, unit: ' s', zero: 'Off' },
    { key: 'privacyHover', label: 'Reveal on hover', hint: 'Not while idle', type: 'checkbox', when: privacyOn },
    { key: 'privacyAmount', label: 'Strength', type: 'range', min: 3, max: 16, step: 1, unit: 'px', when: privacyOn },
    { key: 'privacyShortcut', label: 'Shortcut', hint: () => keyLabel('privacy'), type: 'checkbox' },
    { tab: 'privacy', group: 'What to blur' },
    { key: 'privacyNames', label: 'Chat names', type: 'checkbox', when: privacyOn },
    { key: 'privacyPreviews', label: 'Message previews in the list', type: 'checkbox', when: privacyOn },
    { key: 'privacyPhotos', label: 'Profile photos', type: 'checkbox', when: privacyOn },
    { key: 'privacyMessages', label: 'Messages', hint: 'The whole bubble, with any media in it', type: 'checkbox', when: privacyOn },
    { key: 'privacyMedia', label: 'Photos and videos', type: 'checkbox', when: privacyOn },

    { tab: 'more', group: 'Shortcuts' },
    { dynamic: 'keys', search: 'keyboard shortcuts keys focus mode' },
    { tab: 'more', group: 'Backup' },
    { dynamic: 'backup', search: 'export import settings backup' },
    { tab: 'more', group: 'Custom CSS' },
    { key: 'customCss', label: 'Your own rules', hint: 'Added after the script\u2019s styles. Only paste CSS you trust', type: 'textarea', placeholder: '#main { }' },
  ];

  const PANEL_CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.panel {
  --bg: var(--WDS-surface-default, #161717); --card: var(--WDS-surface-elevated-default, #1d1f1f);
  --line: var(--WDS-lines-divider, rgba(255,255,255,.07)); --fg: var(--WDS-content-default, #e6e9eb);
  --dim: var(--WDS-content-deemphasized, rgba(230,233,235,.58)); --hover: var(--WDS-surface-highlight, rgba(255,255,255,.06));
  --field: var(--WDS-surface-elevated-emphasized, #242626);
  position: fixed; top: 16px; right: 16px; z-index: 2147483647;
  width: 450px; max-width: calc(100vw - 32px); height: min(640px, calc(100vh - 32px));
  display: flex; flex-direction: column; overflow: hidden;
  background: var(--bg); color: var(--fg); border: 1px solid var(--line); border-radius: 16px;
  box-shadow: 0 28px 70px -16px rgba(0,0,0,.65), 0 2px 10px rgba(0,0,0,.3);
  font: 14px/1.35 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
  transform-origin: top right; animation: pop .22s cubic-bezier(0.16, 1, 0.3, 1);
}
.panel.docked { position: absolute; inset: 0; width: auto; height: auto; border: 0; border-radius: 0; box-shadow: none;
  animation: slide .26s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes pop { from { opacity: 0; transform: translateY(-6px) scale(.98); } }
@keyframes slide { from { opacity: .4; transform: translateX(-24px); } }
.panel[hidden] { display: none; }
header { display: flex; align-items: center; gap: 6px; padding: 14px 14px 10px 18px; }
.docked header { padding: 16px 16px 8px 8px; min-height: 64px; }
h1 { flex: 1; font-size: 15px; font-weight: 600; margin: 0; white-space: nowrap; }
.docked h1 { font-size: 20px; font-weight: 500; }
.icon { all: unset; flex: none; width: 34px; height: 34px; display: grid; place-items: center; border-radius: 50%; cursor: pointer; color: var(--dim); }
.icon:hover, .icon:focus-visible { background: var(--hover); color: var(--fg); }
.icon svg { width: 20px; height: 20px; fill: currentColor; }
.back { display: none; }
.docked .back { display: grid; }
.docked .close { display: none; }
.searchbox { position: relative; margin: 0 14px 10px; }
.searchbox svg { position: absolute; left: 12px; top: 50%; width: 16px; height: 16px; transform: translateY(-50%); fill: var(--dim); }
.search { width: 100%; height: 36px; padding: 0 12px 0 36px; border-radius: 10px; border: 1px solid transparent;
  background: var(--field); color: inherit; font: inherit; outline: none; transition: border-color .15s; }
.search:focus { border-color: var(--accent); }
.search::-webkit-search-cancel-button { filter: invert(1) opacity(.5); }
nav { display: flex; gap: 2px; margin: 0 14px; border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: none; }
nav button { all: unset; flex: 1; text-align: center; padding: 8px 4px 10px; font-size: 13px; font-weight: 500; cursor: pointer; color: var(--dim);
  white-space: nowrap; box-shadow: inset 0 -2px transparent; transition: color .15s, box-shadow .2s cubic-bezier(0.16, 1, 0.3, 1); }
nav button:hover { color: var(--fg); }
nav button[aria-selected="true"] { color: var(--fg); box-shadow: inset 0 -2px var(--accent); }
.panel.searching nav { opacity: .35; pointer-events: none; }
.body { flex: 1; overflow: auto; padding: 14px 14px 6px; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
.group { background: var(--card); border-radius: 12px; padding: 4px 16px 6px; margin-bottom: 14px; }
.group h2 { font-size: 12px; font-weight: 600; letter-spacing: .03em; text-transform: uppercase; color: var(--accent); margin: 14px 0 4px; }
.row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 16px; min-height: 48px; padding: 10px 0;
  border-top: 1px solid var(--line); }
/* sliders get their own line under the label, so labels and hints never squeeze into a narrow column */
.row.range { grid-template-areas: "label val" "input input"; row-gap: 8px; }
.row.range > label { grid-area: label; }
.row.range > input { grid-area: input; }
.row.range > .val { grid-area: val; align-self: start; padding-top: 1px; }
.group h2 + .row, .chips > .row:first-child { border-top: 0; }
.row.sub { min-height: 40px; margin-left: 2px; padding: 6px 0 6px 14px; border-top: 0; border-left: 2px solid var(--line); color: var(--dim); }
.row.sub + .row:not(.sub) { margin-top: 4px; }
.row[hidden], .group[hidden], [data-tab][hidden] { display: none; }
.row label { min-width: 0; overflow-wrap: break-word; line-height: 1.3; }
.hint { display: block; margin-top: 4px; font-size: 12.5px; line-height: 1.4; color: var(--dim); }
input[type="color"] { width: 36px; height: 24px; border: 0; border-radius: 7px; padding: 0; background: none; cursor: pointer; }
input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
input[type="color"]::-webkit-color-swatch { border: 1px solid var(--line); border-radius: 7px; }
input[type="range"] { appearance: none; width: 100%; height: 18px; margin: 0; background: transparent; cursor: pointer; }
input[type="range"]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px;
  background: linear-gradient(var(--accent), var(--accent)) 0 / var(--fill, 0%) 100% no-repeat, var(--field); }
input[type="range"]::-webkit-slider-thumb { appearance: none; width: 16px; height: 16px; margin-top: -6px; border-radius: 50%;
  background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.4); transition: transform .15s; }
input[type="range"]:active::-webkit-slider-thumb { transform: scale(1.15); }
input[type="text"] { width: 168px; height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid transparent;
  background: var(--field); color: inherit; font: inherit; outline: none; }
input[type="text"]:focus { border-color: var(--accent); }
input[type="checkbox"] { appearance: none; width: 36px; height: 20px; border-radius: 10px; margin: 0; cursor: pointer;
  background: var(--field); box-shadow: inset 0 0 0 1px var(--line); position: relative; transition: background .18s; flex: none; }
input[type="checkbox"]::after { content: ""; position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%;
  background: var(--dim); transition: transform .2s cubic-bezier(0.16, 1, 0.3, 1), background .18s; }
input[type="checkbox"]:checked { background: var(--accent); box-shadow: none; }
input[type="checkbox"]:checked::after { transform: translateX(16px); background: #fff; }
select { appearance: none; max-width: 196px; height: 32px; padding: 0 30px 0 10px; border-radius: 8px; border: 1px solid transparent;
  background: var(--field) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='%23aab' d='M7 10l5 5 5-5z'/%3E%3C/svg%3E") right 6px center / 18px no-repeat;
  color: inherit; font: inherit; text-overflow: ellipsis; cursor: pointer; outline: none; }
select:focus { border-color: var(--accent); }
option { background: var(--card); color: var(--fg); }
.val { text-align: right; color: var(--dim); font-variant-numeric: tabular-nums; font-size: 12.5px; white-space: nowrap; }
input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
textarea { grid-column: 1 / -1; width: 100%; min-height: 130px; margin-top: 8px; padding: 10px; border-radius: 8px; border: 1px solid transparent; resize: vertical;
  background: var(--field); color: inherit; font: 12.5px/1.5 ui-monospace, Consolas, monospace; outline: none; tab-size: 2; }
textarea:focus { border-color: var(--accent); }
.btn { all: unset; box-sizing: border-box; min-height: 32px; padding: 6px 12px; border-radius: 8px; background: var(--field); cursor: pointer; text-align: center; font-size: 13px; }
.btn:hover { box-shadow: inset 0 0 0 1px var(--accent); }
.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.btn.rec { box-shadow: inset 0 0 0 1px var(--accent); color: var(--accent); }
.note { color: var(--dim); font-size: 12.5px; line-height: 1.4; padding: 8px 0 10px; }
.presets { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 4px 0 14px; }
.presets[hidden] { display: none; }
.preset { all: unset; box-sizing: border-box; display: grid; gap: 6px; padding: 10px; border-radius: 10px; cursor: pointer; font-size: 12.5px; box-shadow: inset 0 0 0 1px var(--line); }
.preset:hover, .preset:focus-visible, .preset[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--accent); }
.preset i { display: flex; gap: 4px; }
.preset b { width: 14px; height: 14px; border-radius: 50%; }
.backup .btns { display: flex; gap: 8px; padding: 4px 0 6px; }
[hidden] { display: none !important; } /* beats the display that button resets set */
.panel.still, .panel.still * { animation: none !important; transition: none !important; }
.empty { color: var(--dim); text-align: center; padding: 32px 0; }
.stats { color: var(--dim); font-size: 12px; padding: 10px 0; }
footer { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px 14px 18px; gap: 8px; color: var(--dim); font-size: 12px;
  border-top: 1px solid var(--line); }
footer button { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 8px; color: var(--fg); font-weight: 500; }
footer button:hover { background: var(--hover); }
`;

  let panelRoot = null;

  function makeInput(f) {
    let input;
    if (f.type === 'select') {
      input = document.createElement('select');
      const opts = typeof f.options === 'function' ? f.options() : f.options;
      for (const [name, value] of opts) input.append(new Option(name, value));
      input.value = settings[f.key];
    } else if (f.type === 'textarea') {
      input = document.createElement('textarea');
      input.value = settings[f.key];
      input.spellcheck = false;
      if (f.placeholder) input.placeholder = f.placeholder;
    } else {
      input = document.createElement('input');
      input.type = f.type;
      if (f.type === 'checkbox') input.checked = !!settings[f.key];
      else input.value = settings[f.key] ?? '';
      if (f.type === 'range') Object.assign(input, { min: f.min, max: f.max, step: f.step });
      if (f.placeholder) input.placeholder = f.placeholder;
    }
    input.id = `f-${f.key}`;
    input.dataset.key = f.key;
    return input;
  }

  // hints that name a shortcut are functions, because shortcuts can be changed
  const hintOf = (f) => (typeof f.hint === 'function' ? f.hint() : f.hint ?? '');

  function renderRow(f) {
    if (f.dynamic) {
      const box = document.createElement('div');
      box.className = f.dynamic;
      return box;
    }
    const row = document.createElement('div');
    row.className = ['row', f.type === 'range' && 'range', f.sub && 'sub'].filter(Boolean).join(' ');
    const label = document.createElement('label');
    label.htmlFor = `f-${f.key}`;
    label.textContent = f.label;
    if (f.hint) {
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = hintOf(f);
      label.append(hint);
    }
    row.append(label, makeInput(f));
    if (f.type === 'range') {
      const val = document.createElement('span');
      val.className = 'val';
      val.dataset.for = f.key;
      val.textContent = fmtValue(f, settings[f.key]);
      row.append(val);
    }
    return row;
  }

  // a slider's readout; `zero` names what 0 means (WhatsApp's default, off, full width)
  const fmtValue = (f, v) => (f.zero && Number(v) === 0 ? f.zero : `${v}${f.unit}`);

  // the filled part of a slider track, which Chrome does not draw on its own for styled ranges
  const paintRange = (r) => r.style.setProperty('--fill', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);

  function buildPanel() {
    const host = document.createElement('div');
    host.id = 'wa-refined-panel';
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = PANEL_CSS;

    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.hidden = true;
    panel.innerHTML = `
<header>
<button class="icon back" title="Back"><svg viewBox="0 0 24 24"><path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/></svg></button>
<h1>WhatsApp Refined</h1>
<button class="icon close" title="Close (Esc)"><svg viewBox="0 0 24 24"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg></button>
</header>
<div class="searchbox"><svg viewBox="0 0 24 24"><path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5-5-5Zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z"/></svg>
<input class="search" type="search" placeholder="Search settings" aria-label="Search settings"></div>
<nav role="tablist">${TABS.map(([id, name]) => `<button role="tab" data-tab-btn="${id}">${name}</button>`).join('')}</nav>
<div class="body"></div>
<footer><span class="footnote"></span><button class="undo" hidden>Undo</button><button class="reset">Reset all</button></footer>`;

    // tabs > groups > rows; rows keep a reference to their field for filtering
    const body = panel.querySelector('.body');
    const rows = [];
    let tabEl = null;
    let groupEl = null;
    for (const f of FIELDS) {
      if (f.group) {
        tabEl = body.querySelector(`[data-tab="${f.tab}"]`);
        if (!tabEl) {
          tabEl = document.createElement('div');
          tabEl.dataset.tab = f.tab;
          body.append(tabEl);
        }
        groupEl = document.createElement('section');
        groupEl.className = 'group';
        groupEl.innerHTML = `<h2></h2>`;
        groupEl.querySelector('h2').textContent = f.group;
        tabEl.append(groupEl);
        continue;
      }
      const el = renderRow(f);
      rows.push([f, el]);
      groupEl.append(el);
    }
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No setting matches';
    body.append(empty);
    root.append(style, panel);

    const search = panel.querySelector('.search');
    const footNote = panel.querySelector('.footnote');
    const undoBtn = panel.querySelector('.undo');
    undoBtn.hidden = !undoState;
    undoBtn.addEventListener('click', () => undoState && replaceSettings(undoState, false));
    renderKeys(panel.querySelector('.keys'), refresh);
    renderBackup(panel.querySelector('.backup'));
    root.renderChatColors = () => renderChatColors(panel.querySelector('.chatcolors'));
    root.renderChatColors();

    function refresh() {
      panel.style.setProperty('--accent', withPalette(settings).accent || '#21c063');
      panel.classList.toggle('still', still());
      footNote.textContent = `${keyLabel('panel')} opens and closes this panel`;
      renderPresets(panel.querySelector('.presets'));
      root.renderChatColors(); // its swatches start from the general colors
      for (const r of panel.querySelectorAll('input[type="range"]')) paintRange(r);
      const q = search.value.trim().toLowerCase();
      panel.classList.toggle('searching', !!q);
      for (const [f, el] of rows) {
        const relevant = !f.when || f.when(settings);
        const text = f.dynamic ? (f.dynamic === 'chips' ? 'hide filter chip ' + el.textContent : f.search ?? '') : f.label + ' ' + hintOf(f);
        if (typeof f.hint === 'function') el.querySelector('.hint').textContent = hintOf(f);
        el.hidden = !relevant || (q && !text.toLowerCase().includes(q));
      }
      for (const g of body.querySelectorAll('.group')) {
        const groupHit = q && g.querySelector('h2').textContent.toLowerCase().includes(q);
        if (groupHit) for (const r of g.querySelectorAll('.row, .chips')) r.hidden = rows.find(([, el]) => el === r)?.[0].when?.(settings) === false;
        g.hidden = ![...g.children].some((c) => c.tagName !== 'H2' && !c.hidden);
      }
      const active = settings.panelTab || 'theme';
      for (const t of body.querySelectorAll('[data-tab]')) t.hidden = !q && t.dataset.tab !== active;
      for (const b of panel.querySelectorAll('[data-tab-btn]')) b.setAttribute('aria-selected', String(b.dataset.tabBtn === active));
      empty.hidden = !q || !!body.querySelector('.group:not([hidden])');
    }

    panel.querySelector('nav').addEventListener('click', (e) => {
      const id = e.target.closest('[data-tab-btn]')?.dataset.tabBtn;
      if (!id) return;
      settings = { ...settings, panelTab: id };
      save(settings);
      body.scrollTop = 0;
      refresh();
    });
    search.addEventListener('input', refresh);

    let frame = 0;
    panel.addEventListener('input', (e) => {
      const el = e.target;
      if (el === search || el.type === 'file') return;
      // undo restores a whole snapshot, so it would drop edits made after it
      dropUndo();
      if (el.dataset?.chatColor) {
        setChatColor(el.dataset.chatColor, el.value);
        return;
      }
      if (el.dataset?.chip) {
        const set = new Set(settings.hiddenFilters);
        el.checked ? set.add(el.dataset.chip) : set.delete(el.dataset.chip);
        settings = { ...settings, hiddenFilters: [...set] };
        applyStyles();
        save(settings);
        return;
      }
      const key = el.dataset?.key;
      if (!key) return;
      const f = FIELDS.find((x) => x.key === key);
      settings = {
        ...settings,
        [key]: f.type === 'checkbox' ? el.checked : f.type === 'range' ? Number(el.value) : el.value,
      };
      if (f.type === 'range') {
        root.querySelector(`[data-for="${key}"]`).textContent = fmtValue(f, settings[key]);
        paintRange(el);
      }
      refresh();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        applyStyles();
        save(settings);
      });
    });

    panel.querySelector('.close').addEventListener('click', () => togglePanel(false));
    panel.querySelector('.back').addEventListener('click', () => togglePanel(false));
    // the first click arms the button, the second one resets
    const resetBtn = panel.querySelector('.reset');
    let armed = 0;
    resetBtn.addEventListener('click', () => {
      if (!armed) {
        resetBtn.textContent = 'Click again to reset';
        armed = setTimeout(() => {
          armed = 0;
          resetBtn.textContent = 'Reset all';
        }, 4000);
        return;
      }
      clearTimeout(armed);
      replaceSettings({ ...DEFAULTS, panelTab: settings.panelTab });
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (search.value) {
          search.value = '';
          refresh();
        } else togglePanel(false);
      }
    });
    // keep WA's global shortcuts from firing while typing in the panel
    for (const type of ['keydown', 'keyup', 'keypress']) panel.addEventListener(type, (e) => e.stopPropagation());

    root.refresh = refresh;
    // after <body> in tree order, so the docked mode can anchor to WA's side drawer
    document.documentElement.append(host);
    return root;
  }

  // Swaps in a whole settings object (reset, import, preset, undo) and rebuilds the panel around it.
  let undoState = null;
  function dropUndo() {
    undoState = null;
    const btn = panelRoot?.querySelector('.undo');
    if (btn) btn.hidden = true;
  }
  function replaceSettings(next, canUndo = true) {
    undoState = canUndo ? settings : null;
    settings = next;
    save(settings);
    applyStyles();
    const host = panelRoot?.host;
    if (!host) return;
    const mode = host.dataset.mode ?? 'floating';
    const scroll = panelRoot.querySelector('.body').scrollTop;
    recording = null;
    host.remove();
    panelRoot = null;
    togglePanel(true, mode);
    panelRoot.querySelector('.body').scrollTop = scroll;
  }

  function button(text, onClick, className = 'btn') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }
  function note(text) {
    const n = document.createElement('div');
    n.className = 'note';
    n.textContent = text;
    return n;
  }

  /** Swatches for the current scheme. */
  function renderPresets(box) {
    const now = withPalette(settings);
    box.replaceChildren(
      ...PRESETS[scheme()].map(([name, ...colors]) => {
        const b = button(name, () => {
          const entries = COLOR_KEYS.map((k, i) => [lightNow ? lightKey(k) : k, colors[i]]);
          replaceSettings({ ...settings, ...Object.fromEntries(entries) });
        }, 'preset');
        b.setAttribute('aria-pressed', String(COLOR_KEYS.every((k, i) => now[k] === colors[i])));
        const dots = document.createElement('i');
        for (const c of [colors[0], colors[3], colors[4], colors[2]]) {
          const dot = document.createElement('b');
          dot.style.cssText = `background: ${c}; box-shadow: 0 0 0 1px rgba(128, 128, 128, .5)`;
          dots.append(dot);
        }
        b.prepend(dots);
        return b;
      }),
    );
  }

  const CHAT_COLORS = [['accent', 'Accent'], ['background', 'Background and wallpaper'], ['bubbleOut', 'Sent messages']];
  function setChatColor(key, value) {
    if (!chatKey) return;
    const mine = settings.chatThemes[chatKey] ?? {};
    const colors = { ...mine[scheme()], [key]: value };
    settings = { ...settings, chatThemes: { ...settings.chatThemes, [chatKey]: { ...mine, [scheme()]: colors } } };
    save(settings);
    applyChatTheme();
    panelRoot.querySelector('.chatcolors .btn').hidden = false;
  }
  function renderChatColors(box) {
    if (!chatKey) {
      box.replaceChildren(note('Open a chat to give it its own colors.'));
      return;
    }
    const own = chatColors();
    const now = { ...withPalette(settings), ...own };
    const rows = CHAT_COLORS.map(([key, name]) => {
      const row = document.createElement('div');
      row.className = 'row';
      const label = document.createElement('label');
      label.htmlFor = `chat-${key}`;
      label.textContent = name;
      const input = document.createElement('input');
      input.type = 'color';
      input.id = `chat-${key}`;
      input.value = now[key];
      input.dataset.chatColor = key;
      row.append(label, input);
      return row;
    });
    const clear = button('Use the general colors', () => {
      const { [chatKey]: mine, ...rest } = settings.chatThemes;
      const { [scheme()]: _, ...other } = mine ?? {};
      settings = { ...settings, chatThemes: Object.keys(other).length ? { ...rest, [chatKey]: other } : rest };
      save(settings);
      dropUndo();
      applyChatTheme();
      renderChatColors(box);
    });
    clear.hidden = !own;
    box.replaceChildren(...rows, clear, note('Applies only to the chat open now. If the chat is renamed, set them again.'));
  }

  /** One button per action; clicking it records the next key press (see the keydown handler). */
  let recording = null;
  function renderKeys(box, refresh) {
    const help = note('');
    const say = (text) => (help.textContent = text ?? 'Click a shortcut and press the new keys. Backspace turns it off, Enter restores the default, Esc cancels.');
    say();
    const rows = ACTIONS.map((a) => {
      const row = document.createElement('div');
      row.className = 'row';
      const label = document.createElement('label');
      label.textContent = a.name;
      label.htmlFor = `k-${a.id}`;
      const b = button(keyLabel(a.id), () => {
        recording?.stop();
        b.textContent = 'Press keys…';
        b.classList.add('rec');
        const stop = () => {
          b.textContent = keyLabel(a.id);
          b.classList.remove('rec');
          recording = null;
        };
        recording = {
          stop,
          key(e) {
            if (/^(Control|Alt|Shift|Meta|AltGraph)$/.test(e.key)) return;
            const combo = comboOf(e);
            const set = (value) => {
              const { [a.id]: _, ...rest } = settings.shortcuts;
              settings = { ...settings, shortcuts: value === a.combo ? rest : { ...rest, [a.id]: value } };
              save(settings);
              dropUndo();
              stop();
              say();
              refresh();
              syncArchive();
              syncQuickMenu();
            };
            if (combo === 'Escape') return stop();
            if (combo === 'Backspace') return set('');
            const next = combo === 'Enter' ? a.combo : combo;
            const problem = comboProblem(next, a.id);
            if (problem) return say(problem);
            set(next);
          },
        };
      });
      b.id = `k-${a.id}`;
      b.addEventListener('blur', () => recording && b.classList.contains('rec') && recording.stop());
      row.append(label, b);
      return row;
    });
    box.replaceChildren(...rows, help);
  }

  function renderBackup(box) {
    const status = note('Saves every option to a file, including colors for single chats. Chat names are stored only as a hash.');
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'application/json,.json';
    file.hidden = true;
    file.addEventListener('change', async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const clean = data?.app === EXPORT_APP ? sanitizeSettings(data.settings) : null;
        if (!clean) throw new Error('not an export');
        replaceSettings({ ...DEFAULTS, ...clean, panelTab: 'more' });
      } catch {
        status.textContent = 'That file is not a WhatsApp Refined export, so nothing changed.';
      }
    });
    const btns = document.createElement('div');
    btns.className = 'btns';
    btns.append(
      button('Export settings', () => {
        const url = URL.createObjectURL(new Blob([exportSettings()], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'whatsapp-refined-settings.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }),
      button('Import settings', () => file.click()),
    );
    box.replaceChildren(btns, file, status);
  }

  const EXPORT_APP = 'whatsapp-web-refined';
  const exportSettings = () => JSON.stringify({ app: EXPORT_APP, format: 1, settings }, null, 2);

  // Values from a file end up in the stylesheet, so each one is checked against what its field allows.
  // Anything unknown or invalid is left out and keeps its default.
  function sanitizeSettings(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
    const isRate = (v) => typeof v === 'number' && v >= 0.25 && v <= 4;
    const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    const special = {
      font: (v) => typeof v === 'string' && !/[;{}<>\\]/.test(v),
      hiddenFilters: (v) => Array.isArray(v) && v.every((id) => typeof id === 'string' && /^[\w-]+$/.test(id)),
      videoVolume: (v) => v === null || (typeof v === 'number' && v >= 0 && v <= 1),
      videoRate: isRate,
      voiceRate: (v) => v === null || isRate(v),
      shortcuts: (v) => isObj(v) && Object.entries(v).every(([id, c]) => ACTIONS.some((a) => a.id === id) && typeof c === 'string' && (c === '' || !comboProblem(c))),
      chatThemes: (v) =>
        isObj(v) &&
        Object.entries(v).every(([k, t]) => /^[a-z0-9]+$/.test(k) && isObj(t) && Object.entries(t).every(([m, colors]) => /^(dark|light)$/.test(m) && isObj(colors) && Object.entries(colors).every(([c, x]) => CHAT_COLORS.some(([id]) => id === c) && isHex(x)))),
    };
    const out = {};
    for (const key of Object.keys(DEFAULTS)) {
      if (!Object.hasOwn(raw, key)) continue;
      const v = raw[key];
      const f = FIELDS.find((x) => x.key === key);
      const ok = special[key]
        ? special[key](v)
        : f?.type === 'color' ? isHex(v)
        : f?.type === 'checkbox' ? typeof v === 'boolean'
        : f?.type === 'range' ? typeof v === 'number' && v >= f.min && v <= f.max
        : f?.type === 'select' ? f.options.some(([, o]) => o === v)
        : f ? typeof v === 'string'
        : false;
      if (ok) out[key] = v;
    }
    return out;
  }

  // mode: 'floating' (Alt+Shift+W, top right) or 'docked' (a page inside WA's settings column)
  function togglePanel(force, mode = 'floating') {
    panelRoot ??= buildPanel();
    const panel = panelRoot.querySelector('.panel');
    const show = force ?? panel.hidden;
    panel.hidden = !show;
    if (!show) recording?.stop();
    if (show) {
      panelRoot.host.dataset.mode = mode;
      panel.classList.toggle('docked', mode === 'docked');
      panel.style.animation = 'none';
      void panel.offsetWidth;
      panel.style.animation = '';
    } else {
      delete panelRoot.host.dataset.mode;
    }
    if (show) {
      renderChipToggles(panelRoot.querySelector('.chips'));
      panelRoot.querySelector('.stats').textContent =
        `This session: ${stats.held} layout animations held, ${stats.retimed} retimed, ${stats.snapped} snapped`;
      panelRoot.refresh();
      if (mode !== 'docked') panelRoot.querySelector('.search').focus();
    }
  }

  /** Filter chips are per account (custom lists), so the toggles are built from the live row. */
  function renderChipToggles(box) {
    box.replaceChildren();
    const chips = [...document.querySelectorAll('[data-testid="chat_list_filters_row"] button[aria-pressed]')]
      .filter((b) => b.id && b.id !== 'all-filter');
    for (const chip of chips) {
      const row = document.createElement('div');
      row.className = 'row sub';
      const label = document.createElement('label');
      label.textContent = `Hide "${chip.getAttribute('aria-label') || chip.textContent.replace(/\d+$/, '').trim() || chip.id}"`;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.dataset.chip = chip.id;
      cb.checked = settings.hiddenFilters.includes(chip.id);
      row.append(label, cb);
      box.append(row);
    }
  }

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

  /* ───────────────────────── panel resize grips ───────────────────────── */

  // Three thin grips anchored to the chat list's right edge and the info panel's edges. While
  // dragging, the new size goes into a CSS variable on <html> (no stylesheet rebuild per frame)
  // and is saved to the setting on release.
  const GRIPS = {
    list: { id: 'wr-grip-list', key: 'listWidth', axis: 'x', prop: '--wr-list-w' },
    info: { id: 'wr-grip-info', key: 'infoWidth', axis: 'x', prop: '--wr-info-w' },
    infoH: { id: 'wr-grip-info-h', key: 'infoHeight', axis: 'y', prop: '--wr-info-h' },
  };
  const gripHosts = {};
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

  function gripBounds(kind) {
    const L = PANEL_LIMITS;
    const vw = window.innerWidth;
    const list = document.querySelector('#side')?.parentElement?.getBoundingClientRect();
    const info = document.querySelector(INFO_OPEN)?.getBoundingClientRect();
    const center = settings.infoLayout === 'center';
    if (kind === 'list') {
      const sideInfo = !center && info ? info.width : 0;
      return [AVATAR_LIST.width, vw - (list?.left ?? 0) - L.main - sideInfo];
    }
    if (kind === 'info') return center ? [L.info, vw - 32] : [L.info, vw - (list?.right ?? 0) - L.main];
    return [L.infoHeight, window.innerHeight - 32];
  }

  function startGripDrag(kind, e) {
    if (e.button !== 0) return;
    const g = GRIPS[kind];
    const target = kind === 'list' ? document.querySelector('#side')?.parentElement : document.querySelector(INFO_OPEN);
    if (!target) return;
    e.preventDefault();
    const rect = target.getBoundingClientRect();
    const start = g.axis === 'x' ? rect.width : rect.height;
    const origin = g.axis === 'x' ? e.clientX : e.clientY;
    // the list grows to the right, the side panel to the left, the centered popup on both sides
    const center = settings.infoLayout === 'center';
    const factor = kind === 'list' ? 1 : center ? 2 : -1;
    const [lo, hi] = gripBounds(kind);
    const root = document.documentElement;
    const host = gripHosts[kind];
    let size = start;

    // the size rules only exist once the setting is non-zero, so seed it with the current size
    if (kind !== 'infoH' && !settings[g.key]) {
      settings = { ...settings, [g.key]: Math.round(kind === 'list' ? Math.max(start, listMin(settings)) : start) };
      applyStyles();
    }
    // the list snaps to avatars only below avatarSnap(), and back out above it, like Telegram
    let avatars = kind === 'list' && settings.listAvatarsOnly;
    root.style.setProperty(g.prop, `${Math.round(start)}px`);
    root.style.setProperty('--wr-resize-cursor', g.axis === 'x' ? 'col-resize' : 'row-resize');
    root.setAttribute('data-wr-resizing', '');
    host.setAttribute('data-drag', '');
    host.setPointerCapture(e.pointerId);

    const move = (ev) => {
      size = clamp(start + ((g.axis === 'x' ? ev.clientX : ev.clientY) - origin) * factor, lo, hi);
      if (kind === 'list') {
        avatars = size < avatarSnap(settings);
        root.toggleAttribute('data-wr-avatars', avatars);
        size = avatars ? size : Math.max(size, listMin(settings));
      }
      root.style.setProperty(g.prop, `${Math.round(size)}px`);
    };
    const end = () => {
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerup', end);
      host.removeEventListener('pointercancel', end);
      host.removeAttribute('data-drag');
      root.removeAttribute('data-wr-resizing');
      const value = kind === 'infoH' ? clamp(Math.round((size / window.innerHeight) * 100), 40, 100) : Math.round(size / 10) * 10;
      if (kind === 'list' && avatars) setPanelSetting('listAvatarsOnly', true);
      else {
        if (kind === 'list' && settings.listAvatarsOnly) setPanelSetting('listAvatarsOnly', false);
        setPanelSetting(g.key, value);
      }
      root.style.removeProperty(g.prop);
    };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
  }

  // saves a setting changed outside the panel and mirrors it into the panel's slider, if open
  function setPanelSetting(key, value) {
    settings = { ...settings, [key]: value };
    save(settings);
    applyStyles();
    const input = panelRoot?.querySelector(`#f-${key}`);
    if (!input) return;
    if (input.type === 'checkbox') input.checked = !!value;
    else input.value = value;
    panelRoot.refresh();
    const f = FIELDS.find((x) => x.key === key);
    const val = panelRoot.querySelector(`[data-for="${key}"]`);
    if (val) val.textContent = fmtValue(f, value);
    if (input.type === 'range') paintRange(input);
  }

  function ensureGrip(kind) {
    if (gripHosts[kind]) return gripHosts[kind];
    const host = document.createElement('div');
    host.id = GRIPS[kind].id;
    host.attachShadow({ mode: 'open' }).innerHTML = `<style>
:host { display: block; touch-action: none; }
.bar { position: absolute; inset: ${GRIPS[kind].axis === 'x' ? '0 2px' : '2px 0'}; border-radius: 2px; background: transparent;
  transition: background .15s .1s; }
:host(:hover) .bar, :host([data-drag]) .bar { background: var(--WDS-accent, #21c063); }
</style><div class="bar"></div>`;
    host.title = 'Drag to resize, double-click to reset';
    host.addEventListener('pointerdown', (e) => startGripDrag(kind, e));
    host.addEventListener('dblclick', () => {
      if (kind === 'list' && settings.listAvatarsOnly) setPanelSetting('listAvatarsOnly', false);
      setPanelSetting(GRIPS[kind].key, DEFAULTS[GRIPS[kind].key]);
    });
    gripHosts[kind] = host;
    return host;
  }

  // Like the archive icon, the grips must come after <body> in tree order for anchoring to work.
  function syncGrips() {
    const root = document.documentElement;
    // while the list edge is dragged, the grip owns this attribute
    if (!root.hasAttribute('data-wr-resizing')) root.toggleAttribute('data-wr-avatars', !!settings.listAvatarsOnly);
    if (!settings.resizeGrips || !document.body) return;
    for (const kind of Object.keys(GRIPS)) {
      const host = ensureGrip(kind);
      if (host.parentNode !== document.body) document.body.append(host);
    }
  }
  setInterval(syncGrips, 1500);

  // Centered info popup: a click outside closes it, like any modal, and does not reach the chat behind.
  let swallowClick = false;
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (settings.infoLayout !== 'center' || e.button !== 0) return;
      const info = document.querySelector(INFO_OPEN);
      const t = e.target;
      if (!info || !(t instanceof Element) || info.contains(t)) return;
      if (t.closest(`${OVERLAYS}, [data-wr-strip-bar], [role="menu"], [role="application"], #wa-refined-panel, [id^="wr-grip"]`)) return;
      const buttons = [...info.querySelectorAll('header button, header [role="button"]')].reverse();
      const byIcon = (re) => buttons.find((b) => re.test(b.querySelector('svg title')?.textContent ?? ''));
      const close = byIcon(/close/) ?? byIcon(/back/);
      if (!close) return;
      e.preventDefault();
      e.stopPropagation();
      close.click(); // before arming the swallow, which would eat this synthetic click too
      swallowClick = true;
      setTimeout(() => (swallowClick = false), 600);
    },
    true,
  );
  for (const type of ['mousedown', 'mouseup', 'click']) {
    document.addEventListener(
      type,
      (e) => {
        if (!swallowClick) return;
        e.preventDefault();
        e.stopPropagation();
        if (type === 'click') swallowClick = false;
      },
      true,
    );
  }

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
})();

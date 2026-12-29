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

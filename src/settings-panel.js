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

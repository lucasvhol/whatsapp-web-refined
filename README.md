<div align="center">

<img src="assets/icon.svg" alt="WhatsApp Web Refined icon" width="112" height="112">

# WhatsApp Web Refined

**A calmer, faster-feeling WhatsApp Web. Refined theme, smarter layout, better media, smoother motion.**

[![CI](https://github.com/lucasvhol/whatsapp-web-refined/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/lucasvhol/whatsapp-web-refined/actions/workflows/ci.yml)
[![Version](https://img.shields.io/github/package-json/v/lucasvhol/whatsapp-web-refined?label=version&color=14b8a6)](package.json)
[![License](https://img.shields.io/github/license/lucasvhol/whatsapp-web-refined?color=14b8a6)](LICENSE)
[![Userscript](https://img.shields.io/badge/userscript-install-14b8a6)](https://raw.githubusercontent.com/lucasvhol/whatsapp-web-refined/main/dist/whatsapp-web-refined.user.js)

[Install](#install) · [Features](#features) · [Settings](#settings) · [Keyboard shortcuts](#keyboard-shortcuts) · [Compatibility](#compatibility) · [Known limitations](#known-limitations) · [FAQ](#faq) · [Development](#development)

</div>

---

WhatsApp Web Refined is a userscript that reworks how WhatsApp Web looks and feels without touching how it works. It re-skins the app through WhatsApp's own design tokens, smooths out the animations that stutter, borrows the best ideas from Telegram, and fixes the small daily annoyances: the media viewer, the gallery, voice note speeds, the archive row, the clutter in the left bar.

Every change is a switch in a settings page that opens inside WhatsApp, next to its own settings. Nothing leaves your browser: the script makes no network requests and stores its settings in your userscript manager.

## Install

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. On Chrome or Edge, turn on **Allow user scripts** for the manager in `chrome://extensions` → **Details**.
3. Open this link and confirm:

   **[Install WhatsApp Web Refined](https://raw.githubusercontent.com/lucasvhol/whatsapp-web-refined/main/dist/whatsapp-web-refined.user.js)**

4. Reload [web.whatsapp.com](https://web.whatsapp.com/).

Your manager checks this repository for updates on its own.

> [!TIP]
> Want it to feel like a desktop app? In Chrome or Edge, open WhatsApp Web and choose **Install page as app**. You get a separate window and a taskbar icon, and the script runs there too. The official Windows app is the same page inside WebView2, but it does not load userscripts.

## Features

| Area | What you get |
| :--- | :--- |
| **Theme** | Refined dark and light palettes that follow WhatsApp's own theme, with presets, your own background, text, accent and bubble colors, and separate colors for single chats. Fainter or no wallpaper doodles. Any installed font, with a custom font field. |
| **Bubbles** | Corner radius, tighter corner on a group's first bubble, borders, shadows, filled, tinted or outlined sent messages, larger text, extra padding, time on hover only, max bubble width. |
| **Panels** | Resize the chat list and the contact or group info panel by dragging their edges, or with sliders. Drag the list all the way left for a Telegram-style column of avatars, with unread counts or dots. Show contact and group info as a centered popup instead of a side panel. |
| **Telegram layout** | Optional one-sided chat with every message on the left and avatars beside each group. Double-click a message to reply. |
| **Left bar** | Visible, auto hide at the screen edge, or hidden with a small dock for the sections you pick. Hide Status, Channels, Communities and Meta AI individually. |
| **Chat list** | Filter chips as pills, compact pills, tabs or hidden, with individual chips hidden. Archive as a row, a compact row, or a small icon in the top bar, left bar or filter bar. A **+** beside the title opens the WhatsApp Refined settings. |
| **Media viewer** | Blurred or translucent backdrop, controls that hide when idle, trimmed toolbar, sliding transitions between photos, a centered thumbnail strip. |
| **Video** | Plays when opened, loops clips up to 30 seconds, remembers volume and speed, speed button, YouTube-style keys. |
| **Voice notes** | The speed button opens a menu from 0.5× to 3× instead of cycling, and your choice is remembered. |
| **Media gallery** | Compact layout, centered or as a side panel, with adjustable thumbnail size. A floating date label while scrolling, single-line date headers, captions on hover. |
| **Motion** | New messages slide in, chats fade in when you switch, search results cascade, photos sharpen as they download, the reply preview slides up. Popups lose their wobble, and drawers open with a single reflow instead of nine. |
| **Privacy blur** | Blur names, previews, photos, messages and media while sharing your screen. Hover reveals an item, and the page can blur itself when idle. |
| **Focus mode** | One shortcut hides the chat list and the left bar. |
| **Settings page** | A **WhatsApp Refined** entry in WhatsApp's own settings, plus a floating panel on <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>W</kbd>, with search and tabs. Export and import your settings, change shortcuts, and add your own CSS. |

## Settings

Open **Settings → WhatsApp Refined** inside WhatsApp, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>W</kbd>. Changes apply instantly, and the search box finds any option by name.

| Tab | Contains |
| :--- | :--- |
| **Theme** | Presets, colors, colors for the open chat, wallpaper doodles, interface font, message text size |
| **Chat** | Bubbles, conversation layout and widths, contact and group info (side panel or popup, size), message motion, voice notes, shortcuts |
| **Sidebar** | Left bar mode, dock items, section shortcuts, hidden sections |
| **List** | Chat list width, avatars only, hidden previews and narrow-row layout, resize grips, filter chips, archive placement, the settings button beside the title |
| **Viewer** | Media viewer, video, media gallery |
| **Motion** | Full or reduced motion, interface animations, popup polish, reflow and easing controls |
| **Privacy** | What to blur, strength, reveal on hover, blur when idle |
| **More** | Shortcuts, export and import, custom CSS |

Settings live in Tampermonkey's storage, so they survive logging out of WhatsApp, which clears the site's own storage.

## Keyboard shortcuts

| Shortcut | Action |
| :--- | :--- |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>W</kbd> | Open or close the settings panel |
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Search chats |
| <kbd>Ctrl</kbd>+<kbd>F</kbd> | Search inside the open chat |
| <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd> | Previous or next chat in the list |
| <kbd>Alt</kbd>+<kbd>1</kbd> … <kbd>7</kbd> | Switch sections of the left bar |
| <kbd>Alt</kbd>+<kbd>A</kbd> | Open archived chats |
| <kbd>Alt</kbd>+<kbd>Z</kbd> | Focus mode: hide or show the chat list |
| <kbd>Alt</kbd>+<kbd>B</kbd> | Turn privacy blur on or off |
| <kbd>Alt</kbd>+<kbd>PgUp</kbd> / <kbd>PgDn</kbd> | Previous or next filter chip |
| Double-click a message | Reply to it |

With a video open in the viewer:

| Shortcut | Action |
| :--- | :--- |
| <kbd>K</kbd> | Play or pause |
| <kbd>J</kbd> / <kbd>L</kbd> | Back or forward 5 seconds, 10 with <kbd>Shift</kbd> |
| <kbd>M</kbd> | Mute |
| <kbd>F</kbd> | Fullscreen |
| <kbd>&lt;</kbd> / <kbd>&gt;</kbd> | Slower or faster |
| <kbd>0</kbd> … <kbd>9</kbd> | Jump to 0 % … 90 % |
| <kbd>↑</kbd> / <kbd>↓</kbd> | Volume |
| <kbd>←</kbd> / <kbd>→</kbd>, <kbd>Home</kbd> / <kbd>End</kbd> | Previous or next item, first or last |

Every shortcut group can be turned off in the settings. The keys in the first table can be changed in **More → Shortcuts**, except <kbd>Alt</kbd>+<kbd>1</kbd> … <kbd>7</kbd>.

## Compatibility

| Platform | Support |
| :--- | :--- |
| Chrome, Edge, Brave with Tampermonkey | Tested |
| Firefox with Tampermonkey or Violentmonkey | Should work, untested. Needs CSS anchor positioning for a few floating buttons. |
| Installed web app (Chrome or Edge) | Same as the browser |
| WhatsApp for Windows (WebView2) | Does not load userscripts |
| Safari | Untested |

## Known limitations

- **WhatsApp changes often.** The script targets stable hooks such as `data-testid` attributes, ids and icon names, never hashed class names. A release can still rename one, and a feature stops matching until it is updated.
- **Media gallery.** WhatsApp always shows 5 columns. The compact layout makes the gallery narrower so tiles get smaller and more fit on screen, instead of adding columns.
- **Date headers in the gallery.** WhatsApp reserves a fixed height for them, so they can be restyled but not made shorter.
- **Double-click to reply.** It opens the message menu out of sight and picks **Reply**. Double-clicking to select a word inside a message no longer selects it while this is on.
- **Chat list rows.** WhatsApp gives every row a fixed height in JavaScript, so hiding previews or showing avatars only restyles rows without making them shorter.
- **Privacy blur.** It covers the page only. Desktop notifications, the open media viewer and the contact info panel are not blurred.
- **Colors for one chat.** WhatsApp shows no chat id in the page, so a chat is recognized by its name. Renaming it drops its colors, and two chats with the same name share them. Only a hash of the name is stored.
- **Panel sizes.** The conversation always keeps at least 360 px, so a wide chat list or info panel shrinks back on a narrow window. Double-click a panel edge to return to WhatsApp's size.
- **<kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd>.** It follows the chat list as rendered, so it moves within the current filter or search results.
- **Language.** Labels in the settings page are in English. WhatsApp itself stays in your language.

## FAQ

<details>
<summary><b>Nothing changes after installing</b></summary>

On Chrome or Edge, check that **Allow user scripts** is on for Tampermonkey in `chrome://extensions` → **Details**, and that the script is enabled in the Tampermonkey dashboard. Reload WhatsApp afterward.

</details>

<details>
<summary><b>The settings page does not open</b></summary>

Press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>W</kbd>, or use the Tampermonkey menu → **Settings**. If neither works, the script hit an error. Tampermonkey hides those from the page console, so open the Tampermonkey dashboard, check for an update, and [open an issue](https://github.com/lucasvhol/whatsapp-web-refined/issues/new/choose) if it persists.

</details>

<details>
<summary><b>A feature stopped working after a WhatsApp update</b></summary>

WhatsApp probably renamed something. Right-click the broken part, choose **Inspect**, and [open an issue](https://github.com/lucasvhol/whatsapp-web-refined/issues/new/choose) with a screenshot of the element and its parents in DevTools. Hide personal chats before uploading.

</details>

<details>
<summary><b>Start over with the default settings</b></summary>

Open the settings panel and press **Reset all** at the bottom.

</details>

<details>
<summary><b>Uninstall</b></summary>

Remove the script in the Tampermonkey dashboard and reload WhatsApp. Everything returns to normal on the next load.

</details>

## Development

`scripts/build.py` joins the files in `src/` into `dist/`. Edit `src/`, never `dist/`: the build overwrites it. The built files are committed so they can be installed straight from GitHub, and CI fails when they are out of date.

Tests run it the way Tampermonkey does, in strict mode at document start, inside [jsdom](https://github.com/jsdom/jsdom).

```bash
npm install
python scripts/build.py          # rebuild dist/
python scripts/build.py --check  # verify the built file is current (CI)
npm test                         # syntax check plus smoke tests
```

### Project structure

| Path | Purpose |
| :--- | :--- |
| `src/modules.json` | Module list and order; add new files here |
| `src/header.js` | Metadata block and notes on how the script hooks into WhatsApp |
| `src/settings.js`, `src/colors.js` | Defaults, option lists, storage and color helpers |
| `src/stylesheet.js` | Every CSS rule, built from the settings |
| `src/page-state.js` | Tags WhatsApp's elements as the page changes |
| `src/motion.js`, `src/interface-motion.js` | Animations, replies, chat switching and dates |
| `src/media-viewer.js`, `src/gallery-date-pill.js`, `src/speed-and-voice.js` | Media viewer, gallery, playback speed and voice notes |
| `src/archive-icon.js`, `src/quick-menu.js`, `src/navigation.js`, `src/panel-resize.js` | Archive and quick menu buttons, left bar and dock, resizable panels |
| `src/settings-panel.js`, `src/whatsapp-settings-entry.js` | Settings panel and its entry in WhatsApp's own settings |
| `src/shortcuts.js` | Keyboard shortcuts and the userscript menu command |
| `dist/whatsapp-web-refined.user.js` | The built userscript, also the install and update URL |
| `scripts/build.py` | Joins `src/` into `dist/` |
| `tests/smoke.test.js` | Boots the script in jsdom, checks the header, the stylesheet, the settings panel and settings migration |
| `assets/` | Project icon, SVG source and the PNG used by Tampermonkey; `assets/legacy/` keeps the previous icon |
| `.github/workflows/ci.yml` | Checks that `dist/` is current and runs the tests on every push and pull request |
| `CHANGELOG.md` | Version history |

All modules share one function scope, so a name declared in one is visible in the others.

To try a change, build, then paste the file in `dist/` into a new Tampermonkey script, or point Tampermonkey at your local file with **Allow access to file URLs** turned on.

### Contributing

- Hook into stable attributes only: `data-testid`, ids, roles and svg `<title>` icon names. Never hashed class names or `@keyframes` names, which change with every WhatsApp release.
- Never use `:has()` in the stylesheet. WhatsApp changes the page constantly, and Chrome restyles broadly on each change. Tag the element in `syncPage()` or `tagMessage()` and match the `data-wr-*` attribute.
- Prefer icon names over `aria-label` text, which changes with the UI language.
- Animate with `opacity`, `translate` and `scale`. WhatsApp positions list rows with `transform`, and the independent properties compose with it.
- Anything a feature adds to the page lives in its own shadow root.
- Bump `version` in `package.json` (the build copies it to the header), and add a line to the changelog.

## Credits

The one-sided chat layout and the column of avatars follow Telegram. No code from it is included.

## License

[MIT](LICENSE) © 2026 lucasvhol

WhatsApp is a trademark of WhatsApp LLC. This project is not affiliated with or endorsed by WhatsApp or Meta.

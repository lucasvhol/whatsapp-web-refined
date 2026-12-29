// ==UserScript==
// @name         WhatsApp Web Refined
// @namespace    https://github.com/lucasvhol
// @version      {{VERSION}}
// @description  A refined, faster-feeling WhatsApp Web: dark theme, bubble styling, Telegram-style layout and shortcuts, better media viewer and gallery, speed menus, smoother motion, all configurable from a native-looking settings page.
// @author       lucasvhol
// @license      MIT
// @homepageURL  https://github.com/lucasvhol/whatsapp-web-refined
// @supportURL   https://github.com/lucasvhol/whatsapp-web-refined/issues
// @updateURL    https://raw.githubusercontent.com/lucasvhol/whatsapp-web-refined/main/dist/whatsapp-web-refined.user.js
// @downloadURL  https://raw.githubusercontent.com/lucasvhol/whatsapp-web-refined/main/dist/whatsapp-web-refined.user.js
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

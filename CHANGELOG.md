# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

### Changed

- **The install link moved** to `dist/whatsapp-web-refined.user.js`. Install once from the new link; settings stay.
- The source is split into modules in `src/` and joined by `scripts/build.py`.

## 0.18.0 - 2026-12-29

### Added

- **Light theme.** The palette follows the theme set in WhatsApp's own settings, light, dark or system, and each has its own colors.
- **Theme presets** for dark and light.
- **Colors for one chat**: accent, background and sent messages, in **Theme → This chat**.
- **Focus mode** hides the chat list and the left bar with **Alt+Z**.
- **Custom shortcuts** in the new **More** tab, which also refuses keys that are already taken.
- **Export and import settings**, and an **Undo** button after a reset, an import or a preset.
- **Reduced motion**, which follows the system setting by default.
- **Custom CSS** box.

## 0.17.0 - 2026-12-29

### Added

- **Privacy blur**, off by default: blurs chat names, message previews, profile photos, messages, and photos and videos, each with its own switch. Hover to reveal, toggle with **Alt+B**, or let the page blur itself after a while without input. Settings are in the new **Privacy** tab.

## 0.16.1 - 2026-12-29

### Fixed

- WhatsApp got slow with the script on: scrolling the chat list took about 45 ms per frame, against 9 ms without it. The stylesheet no longer uses `:has()`, which made Chrome restyle the page on every change. One observer now tags the elements the rules need.
- **Alt+↑ / ↓** at the first or last chat kept retrying forever, and each press added another loop.
- The playback speed menu stayed open while the page scrolled under it.
- **Alt+PgUp / PgDn** could land on a chip that opens a menu instead of filtering.

### Changed

- **Reset all** asks for a second click.

## 0.16.0 - 2026-12-21

### Added

- With message previews hidden, the chat list can be resized down to 180 px, and **Adapt rows to narrow widths** rearranges rows below 320 px: a slimmer avatar column, the time under the name, and the pin and unread badges on that line.

### Changed

- Settings panel copy and spacing: clearer option names and hints, sliders on their own line, readouts that say **Default**, **None**, **Off** or **Full** instead of 0, and indented sub-options.
- Chat list options moved to **List → Chat list**, and contact and group info options to their own **Chat → Contact and group info** group.

## 0.15.2 - 2026-12-21

### Changed

- The **+** beside the WhatsApp title now opens and closes the WhatsApp Refined settings panel, instead of WhatsApp's own menu. It turns into × while the panel is open.

## 0.15.1 - 2026-12-21

### Fixed

- A faint vertical line ran down the conversation when the chat list was resized or showed avatars only. It was the edge of WhatsApp's hidden drawer row, which stayed at the default 30%. That row now follows the list width, and settings, archived and new chat open at the list's width too.
- The info panel resize grips stayed in the page while the panel was closed, because one of their CSS rules was invalid.

## 0.15.0 - 2026-12-21

### Added

- Avatars-only chat list, like Telegram: drag the list edge all the way left, or turn it on in **Chat → Panels**. Unread chats show a count or a dot on the avatar, or nothing. Settings, archived and new chat open at full width.
- Hide message previews in the chat list, leaving the name, time and unread count.

## 0.14.0 - 2026-12-21

### Added

- A **+** button right after the WhatsApp title opens WhatsApp's main menu (new group, starred messages, select chats, and so on) right under it. Turn it off in **List → Top bar**.

### Fixed

- The loading screen showed dark boxes around the WhatsApp logo with a custom background. The theme now also sets the `-RGB` versions of WhatsApp's color tokens, which the logo shimmer and other translucent layers read.

## 0.13.0 - 2026-12-21

### Added

- Resizable panels: drag the right edge of the chat list or the edge of the contact and group info panel, or set their widths in **Chat → Panels**. Double-click an edge to reset.
- Contact and group info can open as a centered popup, with its own width and height. A click outside closes it.

## 0.12.1 - 2026-12-21

### Changed

- New project icon for the userscript and the README. The previous icon is kept in `assets/legacy/`.

## 0.12.0 - 2026-12-18

### Added

- Search results and filter switches cascade in, animating only rows that are new.
- Downloaded photos sharpen in, and download spinners pop in instead of appearing at full size.
- The reply preview slides up above the composer.
- Double-click a message to reply.
- Alt+↑ and Alt+↓ open the previous and next chat in the list.
- Ctrl+K focuses the chat search, Ctrl+F opens search inside the current chat.
- Hovering a message time shows the full date.

## 0.11.1 - 2026-12-18

### Fixed

- The settings panel did not open in strict mode, from any entry point.
- The profile button was tagged as Media when WhatsApp showed a placeholder icon, and Calls was not tagged when it appeared late. Tags now refresh every two seconds.

## 0.11.0 - 2026-12-18

### Added

- Compact media gallery, centered or as a side panel, with a thumbnail size slider.
- Floating date label while scrolling the gallery, and single-line date headers.

## 0.10.0 - 2026-12-18

### Added

- "WhatsApp Refined" entry in WhatsApp's own settings, opening the panel as a native-looking page.

### Changed

- Redesigned settings panel with WhatsApp's colors, search, tabs and hints. Option labels no longer get cut off.

## 0.1.0 to 0.9.0 - 2026-12

Initial development: motion smoothing, refined dark theme, typography and density, left bar and filter chip modes, archive placements, dock, bubble styling, Telegram-style one-sided layout with avatars, media viewer improvements, video controls, speed menus for voice notes and videos, and message animations.


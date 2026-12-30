# Changelog

## 0.1.10 — 2026-12-30

- List Swap shortcuts under its new package name `@miorin/dsh-shortcut-swap`.

## 0.1.9 — 2026-12-30

- Group the five phone features under Mobile utilities and the three plugin page features under Plugin page tools.
  Keep both bundles discoverable at their components’ locations.
- Remove Agent preset switch from the catalog.
- Show Workspace commands in the title bar and right panel filters after its launcher moved out of the message box.

## 0.1.8 — 2026-12-29

- List Workspace commands under Workspaces and files with a workflow notice and protect it
  from replacement while enabled.
- Support bulk installation of standard plugins and bulk removal of Atlas plugins.
- Keep the independent developer recovery tool outside Universe search, discovery and maintenance.

## 0.1.7 — 2026-12-29

- Split official and other plugins into three-column Universe search results.
- Add `Mod+F` and slash shortcuts to focus search using the DSH shortcuts service.
- Refresh discovery data and icons for the finalized DSH `0.4.0` lineup.

## 0.1.6 — 2026-12-29

- Retire the three standalone activity collector packages (`@miorin/dsh-background-jobs-sidebar`,
  `@miorin/dsh-approval-inbox`, and `@miorin/dsh-question-inbox`) from the catalog (`71 -> 68`) after merging them
  into `@miorin/dsh-activity-hub` `0.1.4` as built-in sub-plugins.
- Refresh `@miorin/dsh-plugin-search` to `0.1.4` in the bundled catalog.

## 0.1.5 — 2026-12-29

- Remove retired **Local Instruct Models** (`@miorin/dsh-local-instruct-models`) from the catalog now
  that **Dictation refinement** downloads and runs local dictation models directly.
- Mark **Close shortcuts** (`@miorin/dsh-close-shortcuts`) as macOS-only in the offline catalog.

## 0.1.4 — 2026-12-28

- Admit **Desktop input** (`@miorin/dsh-desktop-input`) under **Writing and dictation** with platform icons,
  a **Heads up** workflow notice, and live helper protection.
- Remove **Heads up** from **ACP external agents** now that `ask_acp` defaults off.
- Adopt shared client micro-UI and diagnostic formatting helpers from `@miorin/dsh-client-micro-ui` `0.1.1`
  and `@miorin/dsh-plugin-manager-ui` `0.1.1`.

## 0.1.3 — 2026-12-28

- Mark plugins that significantly change everyday actions with a pinwheel.
  Hover over it, focus it or tap it to read what changes, or select **Heads up** in plugin details.
  The installation preview shows the explanation directly.
- Mark plugins that are still being tried out as **Experimental**, and find them by searching for that word.
- Show phone, macOS, Windows and Linux icons beside plugins made for those platforms, and find them by platform name.
- Keep phone plugins in a folded **Mobile** group at the end of the list on tablets and computers.
  On a phone they stay in their usual groups.
- Remove the starter routes. The guide in Atlas Profile covers them.
- Follow the rename of **Swipe back** to `@miorin/dsh-mobile-swipe-back`.
- Load the page from its own file on first opening, so DSH starts with less to load.
- Redact more kinds of file paths and queries in saved diagnostics.

## 0.1.2 — 2026-12-26

- Install and update plugins by the exact version you reviewed instead of a moving dist-tag,
  so package-manager release-age filters cannot downgrade a fresh release to an older line.
  Plain exact versions in `package.json` stay eligible for update checks; `=` and `~` remain pinned.
- Surface sanitized host and package-manager error details when an install, update, toggle, or uninstall fails.

## 0.1.1 — 2026-12-26

- Fold **Session menu** into **Sidebar list** on the map and under Filter,
  because the menu of a session opens from its row.
  The conversation on the map is no longer covered by a menu that belongs elsewhere.
- Include **Compact top bar** under **Layout and appearance**.

- Recognize members that another plugin brings along.
- Start from a map of DSH above the list.
  Click a place to see only the plugins that appear there, or point at a plugin to see its places light up.
  The location label on a row narrows the list the same way.
- Starter routes are now seven short names beside the map.
  Point at one to read what it is for.
  Choosing one shows just its plugins, with its description and the next step above them.
  They make room for the Profile column, which has the same presets.
- Take the routes from the presets of Profile, so both always name the same plugins.
  New routes cover the changes of a turn, carrying context into a new session, a shorter session list,
  and switching models and agents.
- Workspace Switcher opens with a shortcut, so it no longer claims a place in the title bar.
- One Map button in the page heading folds the map and the routes, and nothing is left behind.
- Keep the views, search and filter in reach while the list scrolls.
  Beneath them, the purposes of a long list show where you are and jump to another one.
- Choose any of the 10 locations under Filter from a plain list.
  The map there moved to the page.
- Keep the Profile column below DSH's fixed page header while the list scrolls,
  and keep Profile's apply bar fully visible on narrow pages.
- Keep the plugin list on a straight path while the Profile column opens or closes.
  The search box may wrap on the way and no longer pushes the list up and down.
- Let the Profile column slide back out when it is closed before it has fully opened, instead of vanishing at once.
- Show the line DSH 0.4 draws below the selected plugin tab, and the whole keyboard focus ring.
  The scrolling tab strip used to cut them off.
- Keep the Filter menu inside the window on narrow pages.
- Include **Last interaction time** under **Sessions**, and refresh **Voice input (Qwen3-ASR)** discovery copy.

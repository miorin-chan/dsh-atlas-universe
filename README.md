# Universe Modular Improvement Plan

[简体中文](README.zh.md)

Use **Plugins → Universe** to discover features, manage DeepSeek Harness (DSH) plugins and check Atlas compatibility.
Universe works on its own.

## Install from source

Run `pnpm install --frozen-lockfile` in this checkout to build the plugin.
Select this directory in **Plugins → Add plugin**.
Keep the directory in place while linked.
You can disable **Universe Modular Improvement Plan** in **Plugins**.

## Migrate from standalone plugins

In **Plugins → Installed**, note which features you enabled and uninstall the corresponding standalone plugins.
Install the new bundle from Universe and adjust its component switches in plugin details.
The old and new packages share component IDs, so avoid enabling them together.
Universe leaves the old plugins installed until you remove them.

- **Plugin page tools** combines Plugins panel shortcut, Plugins landing page and Plugin tab order.
- **Mobile utilities** combines Full-width mobile sidebar, iOS top clearance,
  Swipe back, Tap to focus and Collapse composer.
  The last two are disabled by default.

**Agent preset switch** has left the catalog.
Choose an agent before the first turn or use **Workspace Default Preset** to set a default for new sessions.

## Find features and manage plugins

**Modular Improvement Plan** lists every Atlas feature by purpose, and you can read about missing ones offline.
Search for `old title`, click the part of DSH you want to change on the map, or choose a purpose under **Filter**.
Press `Mod+F` to focus the search box.
The search box stays on top while you scroll, with the purposes beneath it to jump to.
Click an installed plugin to unfold its settings below the row, and again to fold them.
Several can stay open at once. Click a missing one for its description, or **Install** at the end of its row.
**Official DSH plugins** lists official bundles and connectors.
**Other plugins** lists third-party plugins outside Atlas.
Both also unfold the version, source and bundled documentation.
The independent developer recovery tool stays outside Universe.
Manage it from the native DSH plugin page. Atlas version checks exclude official and other plugins.
Search results appear in a single list grouped by **Modular Improvement Plan**,
**Official DSH plugins** and **Other plugins**.
Click a view button next to the search field to jump to its group.
Buttons for groups with no matches are disabled.
To uninstall a plugin or manage its components, choose **View plugin details** at the end of the unfolded part.

The pinwheel marks plugins whose default settings significantly change what happens during everyday tasks.
Hover over, focus or tap the icon, or select **Heads up** beside the title in plugin details.
The installation preview shows the explanation directly.

**Experimental** marks plugins whose features and controls may still change.
Search for `Experimental` to find them.

A phone, macOS, Windows or Linux icon beside a title marks plugins made for those platforms.
Plugins without an icon suit every platform.
Hover over an icon for its name, or search for a platform by name to find the series members made for it.
Plugins that do not target this device appear in a **May not be compatible with this platform.** section
at the end of the list, grouped by platform and unfolded by default (each group can still be folded).

- Enable the updated **Plugin search** for a switch on every installed row,
  and a way to uninstall disabled third-party plugins there.
  It also searches components and aliases, and adds statuses to **Filter**.
- Enable the updated **Atlas Profile** to see its settings beside the plugin list.
  Each column scrolls on its own.
  **Show Profile** hides or restores the column, and this browser remembers the choice.
  Turn on **Two-way locate**, then click an entry in either column to scroll the other one to its counterpart.
  Click again for the next match. Entries unfold their settings again once you turn it off.
  On a narrow page, open the **Profile** view instead.
  The list button beside a setting finds its plugin in the list and unfolds the settings there.
  **Open in Settings** beside the Profile heading leads to the same page in Settings,
  and **Open Universe** there leads back.
- Profile lists up to three suggestions below its settings.
  Shuffle locally or open a preview.
- **Install** looks up an available version right away.
  Review the package, compatible version, primary registry and possible fallback registries.
  **Confirm installation** installs and enables this plugin.
  Unpublished plugins and unverified releases cannot be installed here.
  Review any required build script approvals separately in **Plugins → Add plugin**.

## Bulk actions

Clear the search field and filters.
Open **Modular Improvement Plan**, scroll to the end of the list and expand **Bulk actions**.

- **Install all standard plugins** installs and enables missing members without a notice,
  experimental label or platform icon.
  Installed plugins keep their current versions and settings.
  Disabled plugins stay disabled.
- **Uninstall all Atlas plugins** removes every installed feature, including disabled and marked ones.
  Universe and Profile stay installed unless you select **Also uninstall Universe and Profile**.
  If you installed them together, the Atlas bundle counts as one package.

Save your drafts and review the list and any skipped items before confirming.
**Stop after current** keeps completed changes.
If a feature fails to uninstall, the management tools stay available so you can check the remaining items.
Uninstalling a local plugin keeps its source directory.
If a link remains, Universe skips that location during installation.

## Review versions

1. Open **Plugins → Universe** to see local compatibility information for installed packages in the bundled catalog.
2. Select **Check versions** to query the registry for eligible packages.
   Plugins with an update, a problem or a failed check appear under **To review**,
   where you can retry failures one by one.
3. Select upgrades and choose any rollbacks individually.
   Open **Review changes** to check versions and sources.
   Older versions may lack features you use.
   Confirm rollbacks separately before applying the changes.
4. Check each result. **Stop after current** leaves completed changes in place.
   If DSH requires a restart, finish any unsaved edits first.

Universe does not check local links, pinned versions, `~` ranges,
protected enabled services or packages it cannot safely replace.
Those that no longer fit this DSH still appear under **To review** for you to update.
Members that came with another plugin, such as **Modular Improvement Plan**, are not checked either.
Update that plugin instead. Version maintenance does not install missing catalog members or update Universe itself.
Check results are cached locally for up to 24 hours.
Universe checks the registry and installation again before applying changes.

## Interrupted changes

Save your drafts first. DSH may remove a plugin before installing the selected version.
DSH may also recheck other dependencies.
If a package stays unavailable in the registry, it can block other changes.
Check the source before retrying.
If the installation definitively fails and the package is absent, Universe tries once to restore the previous version.
Check the result in Plugins, as the restored version may be pinned.
If the plugin is still missing, choose **Check recovery version** under **To review → Interrupted installation**.
You can select and confirm reinstallation only if the target still matches.
Reopening Universe never resumes a change automatically.

[Project documentation](docs/README.md)

# Universe Modular Improvement Plan

[简体中文](README.zh.md)

After changing your DeepSeek Harness (DSH) version, use **Plugins → Universe** to see
which installed Atlas plugins need attention.
Each plugin can have its own compatible version.
Atlas Profile and Atlas Dev are optional.

## Install from source

Requires DSH 0.3.0-rc.4 or later. Run `pnpm install --frozen-lockfile` in this checkout to build the plugin.
Select this directory in **Plugins → Add plugin**.
Keep the directory in place while linked.
You can disable **Universe Modular Improvement Plan** in **Plugins**.

## Review versions

1. Open **Plugins → Universe** to see local compatibility information for installed packages in the bundled catalog.
2. Select **Check versions** to query the registry for eligible packages.
   Retry individual failed checks as needed.
3. Select upgrades and choose any rollbacks individually.
   Open **Review changes** to check versions and sources.
   Older versions may lack features you use.
   Confirm rollbacks separately before applying the changes.
4. Check each result. **Stop after current** leaves completed changes in place.
   If DSH requires a restart, finish any unsaved edits first.

Universe skips local links, pinned versions, `~` ranges, protected enabled services
and packages it cannot safely replace.
It does not install missing catalog members or update itself.
Check results are cached locally for up to 24 hours.
Universe checks the registry and installation again before applying changes.

## Interrupted changes

Save your drafts first. DSH may remove a plugin before installing the selected version.
DSH may also recheck other dependencies.
If a package stays unavailable in the registry, it can block other changes.
Check the source before retrying.
If the installation definitively fails and the package is absent, Universe tries once to restore the previous version.
Check the result in Plugins, as the restored version may be pinned.
If the plugin is still missing, return to the list and choose **Check recovery version**
under **Interrupted installation**.
You can select and confirm reinstallation only if the target still matches.
Reopening Universe never resumes a change automatically.

[Project documentation](docs/README.md)

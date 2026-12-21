// Native primitives bring their own look. This sheet only lays them out and repeats the metrics of the
// Plugins page cards (DSH 0.3.0-rc.4), so rows here, in search results and in Installed line up.
const ring = `outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));`

export const styles = `
.dsh-universe { position: relative; min-width: 0; color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 20px; }
.uv-header { display: flex; align-items: center; min-height: 28px; margin-bottom: 16px; }
.uv-header h2 { margin: 0; min-width: 0; font-size: 16px; line-height: 24px; font-weight: 600; overflow-wrap: anywhere; }
.uv-compare { position: absolute; top: 0; right: 0; }
.uv-compare[aria-pressed=true] { background: var(--dsw-alias-interactive-bg-active); }
.uv-columns[data-beside] { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; gap: 32px;
  --uv-pane: calc(100dvh - var(--plugin-header-scroll-padding, 8px) - 32px); min-height: var(--uv-pane); }
.uv-main { min-width: 0; }
/* The column scrolls on its own, so any setting can sit next to any plugin. */
.uv-aside {
  position: sticky; top: calc(var(--plugin-header-scroll-padding, 8px) + 8px); display: flex; box-sizing: border-box; min-width: 0;
  max-height: clamp(240px, calc(var(--uv-fill, 100dvh) - 24px), var(--uv-pane)); overflow: hidden;
  border: .5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-panel); background: var(--dsw-alias-bg-layer-2);
}
.uv-aside > div { flex: 1; min-width: 0; padding: 20px 20px 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; }
.uv-aside > div::after { content: ''; display: block; height: 20px; }
.uv-page { container: universe / inline-size; display: flex; flex-direction: column; gap: 16px; min-width: 0; }

[data-mode=universe] + div .uv-page { padding-top: 8px; }

.uv-search { position: relative; display: flex; align-items: center; margin-bottom: 16px; }
.uv-input { flex: 1; min-width: 0; padding-inline-end: 34px; }
.uv-input input::-webkit-search-cancel-button { display: none; }
.uv-clear { position: absolute; inset-inline-end: 3px; width: 28px; padding: 0; color: var(--dsw-alias-label-secondary); }
.uv-results, .uv-view { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.uv-views { overflow-x: auto; scrollbar-width: none; }
.uv-topics { display: flex; flex-wrap: wrap; gap: 4px; }
.uv-topic { padding-inline: 9px; color: var(--dsw-alias-label-secondary); }
.uv-topic[aria-pressed=true] {
  color: var(--dsw-alias-label-primary); font-weight: 600; background: var(--dsw-alias-interactive-bg-active);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-border-l2);
}

.uv-summary {
  overflow: hidden; border: .5px solid var(--dsw-alias-settings-card-stroke); border-radius: var(--dsw-radius-xl);
  background: var(--dsw-alias-settings-card-fill);
}
.uv-main > .uv-summary { margin-bottom: 16px; }
.uv-summary-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-height: 64px; box-sizing: border-box; padding: 12px 16px; }
.uv-summary-row > .uv-copy { flex: 1 1 180px; gap: 2px; }
.uv-summary-row > button { flex: none; }
.uv-glyph {
  display: inline-flex; flex: none; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 50%;
  corner-shape: round; background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-secondary);
}
.uv-glyph[data-tone=info] { --uv-tone: var(--dsw-alias-state-business-primary); }
.uv-glyph[data-tone=success] { --uv-tone: var(--dsw-alias-state-success-primary); }
.uv-glyph[data-tone=warn] { --uv-tone: var(--dsw-alias-state-warn-primary); }
.uv-glyph[data-tone=error] { --uv-tone: var(--dsw-alias-state-error-primary); }
.uv-glyph:not([data-tone=neutral]) { color: var(--uv-tone); background: color-mix(in srgb, var(--uv-tone) 10%, transparent); }
.uv-sub { font-size: 12.5px; line-height: 18px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.uv-progress { display: block; appearance: none; width: 100%; height: 3px; border: 0; background: var(--dsw-alias-bg-module-platform); }
.uv-progress::-webkit-progress-bar { background: transparent; }
.uv-progress::-webkit-progress-value { background: var(--dsw-alias-state-business-primary); }
.uv-alert { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.uv-alert > span:not([data-state]) { flex: 1; min-width: 0; }
.uv-summary > .uv-alert { padding: 8px 16px; border-top: .5px solid var(--dsw-alias-border-l2); }

.uv-group { min-width: 0; }
.uv-group-title { display: flex; margin: 0 0 4px; font-size: 14px; line-height: 22px; font-weight: 500; }
.uv-fold {
  display: flex; align-items: center; margin: 0; padding: 0; border: 0; border-radius: var(--dsw-radius-xs); background: none;
  color: inherit; font: inherit; text-align: start; cursor: pointer;
}
.uv-fold:focus-visible { ${ring} outline-offset: 2px; }
.uv-fold .uv-chevron { margin-inline-start: 4px; }
.uv-count { margin-inline-start: 6px; font-weight: 400; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.uv-chevron { display: inline-flex; flex: none; color: var(--dsw-alias-label-tertiary); }
.uv-chevron .uv-turned { transform: rotate(180deg); }

.uv-list, .uv-changes { margin: 0; padding: 0; list-style: none; }
.uv-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
.uv-row { min-width: 0; margin-inline: -8px; border-radius: var(--dsw-radius-xl); }
.uv-card { position: relative; display: flex; align-items: center; gap: 12px; min-width: 0; padding: 8px; border-radius: inherit; scroll-margin-block: 72px; }
.uv-open, .uv-static { display: flex; flex: 1; align-items: center; gap: 14px; min-width: 0; margin: 0; padding: 0; text-align: start; }
.uv-open { border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
/* The whole card opens the row. Sibling controls stay above it with their own targets. */
.uv-open::after { content: ''; position: absolute; inset: 0; border-radius: var(--dsw-radius-xl); }
.uv-open:focus-visible { outline: none; }
.uv-open:focus-visible::after { ${ring} outline-offset: -2px; }
.uv-card > :is(.uv-check, .uv-action) { position: relative; z-index: 1; flex: none; }
.uv-check { padding: 8px 0 8px 4px; }
.uv-check > span:last-child { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.uv-art {
  display: grid; flex: none; place-items: center; box-sizing: border-box; width: 40px; height: 40px; overflow: hidden;
  border: .5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-lg);
}
.uv-art img { object-fit: contain; }
.uv-copy { display: flex; flex: 1; flex-direction: column; gap: 2px; min-width: 0; }
.uv-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; min-width: 0; }
.uv-title { font-size: 14px; line-height: 20px; font-weight: 500; overflow-wrap: anywhere; }
.uv-version { font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.uv-version[data-change] { color: var(--dsw-alias-label-primary); }
.uv-description { overflow: hidden; font-size: 13px; line-height: 18px; color: var(--dsw-alias-label-tertiary); text-overflow: ellipsis; white-space: nowrap; }
.uv-row:has([aria-expanded=true]) { background: var(--dsw-alias-bg-module-platform); }
.uv-row:has([aria-expanded=true]) .uv-description { white-space: normal; }
.uv-detail { display: flex; flex-direction: column; gap: 12px; padding: 4px 16px 16px 62px; }
.uv-row:has(.uv-check) .uv-detail { padding-inline-start: 94px; }
.uv-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.uv-facts { display: grid; grid-template-columns: fit-content(45%) minmax(0, 1fr); gap: 6px 16px; margin: 0; font-size: 13px; line-height: 18px; }
.uv-facts > div { display: contents; }
.uv-facts dt { color: var(--dsw-alias-label-tertiary); }
.uv-facts dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
.uv-facts code { font-family: var(--dsw-font-family-code, ui-monospace, monospace); font-size: 12px; }
.uv-message { display: flex; align-items: flex-start; gap: 8px; margin: 0; font-size: 13px; line-height: 20px; }
.uv-message > [data-state] { flex: none; margin-top: 5px; }
.uv-message > [data-state=ongoing] { margin-top: 3px; }
.uv-note { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-tertiary); }
/* The page body reserves 48px below its content. Sticky bars count from there. */
.uv-view { --ap-bottom-inset: -48px; }
.uv-bar {
  position: sticky; bottom: -36px; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px 8px;
  padding: 8px 8px 8px 16px; border-radius: var(--dsw-radius-xl); background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-prominent);
}
.uv-selected { flex: 1 1 auto; font-size: 13px; font-variant-numeric: tabular-nums; }

/* Modal renders into the document body, outside this page. */
.uv-dialog[role=dialog] { width: min(480px, 100%); max-height: 100%; font-size: 14px; line-height: 22px; }
.uv-dialog .uv-group { display: flex; flex-direction: column; gap: 8px; }
.uv-dialog .uv-group-title { margin: 0; }
.uv-dialog .uv-facts { grid-template-columns: minmax(96px, max-content) minmax(0, 1fr); }
.uv-dialog .uv-scroll { min-height: 0; overflow: auto; overscroll-behavior: contain; }
.uv-dialog .uv-scroll > :last-child { display: flex; flex-direction: column; gap: 16px; }
.uv-intro { display: flex; align-items: flex-start; gap: 14px; }
.uv-intro > div { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; }
.uv-intro p { flex-basis: 100%; margin: 0; }
.uv-changes > li { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 12px; padding: 8px 0; }
.uv-changes > li:first-child { padding-top: 0; }
.uv-changes > li + li { border-top: .5px solid var(--dsw-alias-border-l2); }
.uv-changes small { flex-basis: 100%; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }

@media (hover: hover) {
  .uv-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
  .uv-row:has([aria-expanded=true]):hover { background: var(--dsw-alias-bg-module-platform); }
}
.uv-card:has(> .uv-open:active) { background: var(--dsw-alias-interactive-bg-active); }
@container universe (width < 400px) {
  .uv-detail, .uv-row:has(.uv-check) .uv-detail { padding-inline-start: 16px; }
}
@media (pointer: coarse) {
  .uv-topic { min-height: 36px; }
  .uv-input input { font-size: 16px; }
}
/* Folds slide both ways and arriving content fades, at the pace of the native dialogs. Unfold waits for these to end. */
@keyframes uv-fade { from { opacity: 0; } }
@keyframes uv-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes uv-aside { from { opacity: 0; transform: translateX(8px); } }
@media (prefers-reduced-motion: no-preference) {
  .dsh-universe, .uv-dialog { --uv-motion: var(--ds-transition-duration, .2s) var(--ds-ease-in-out, cubic-bezier(.4, 0, .2, 1)); }
  .uv-chevron svg { transition: transform .16s ease; }
  .uv-progress::-webkit-progress-value { transition: inline-size .2s ease; }
  .uv-row, .uv-card { transition: background-color .12s ease; }
  .uv-glyph { transition: color var(--uv-motion), background-color var(--uv-motion); }
  .uv-glyph > *, .uv-alert, .uv-results, .uv-view > *, .uv-main > .uv-summary { animation: uv-fade var(--uv-motion); }
  .uv-view > .uv-bar { animation-name: uv-rise; }
  .uv-aside { animation: uv-aside var(--uv-motion); }
  .uv-unfold { interpolate-size: allow-keywords; overflow-y: clip; transition: height var(--uv-motion), opacity var(--uv-motion); }
  .uv-unfold[inert] { height: 0; opacity: 0; }
  @starting-style { .uv-unfold[data-opening] { height: 0; opacity: 0; } }
}
`

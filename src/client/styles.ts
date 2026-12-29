// Native primitives bring their own look. This sheet only lays them out.
// The search plugin repeats the card metrics in its results, so change them together.
const ring = `outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));`

export const styles = `
/* How far the side column is open, from 0 to 1. The page and its direct children read it, and nothing below them does. */
@property --uv-split { syntax: '<number>'; inherits: false; initial-value: 0; }
.dsh-universe[data-compare] { --uv-split: 1; }
.dsh-universe > * { --uv-split: inherit; }
.dsh-universe {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 16px 12px; min-width: 0;
  color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 20px;
  /* What sticks inside the scroll area starts below the page header, plus 8px of air. DSH either names that distance or the height of its header. */
  --uv-head: var(--plugin-header-scroll-padding, calc(var(--plugin-header-compact-height, 0px) + 8px));
  /* The 48px below the content belong either to the scroll area, where sticky bars count from above them, or to the tab.
     Only the DSH that names the distance above keeps them in the scroll area. */
  --uv-foot: clamp(0px, var(--plugin-header-scroll-padding, 0px) * 48, 48px);
}
/* The button column belongs to the page and keeps its place while the heading text changes. */
.uv-header { position: relative; grid-area: 1 / 1; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 0 12px; min-width: 0; min-height: 28px; }
.uv-header:not(:has(~ .uv-beside)) { grid-column: 1 / -1; }
.uv-actions { display: flex; gap: 8px; }
.uv-headline { min-width: 0; }
/* Below a title, the facts have the whole line to themselves. */
.uv-headline:has(> h2) { display: contents; }
.uv-headline > h2 + * { grid-area: 2 / 1 / auto / -1; }
.uv-headline h2 { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; overflow-wrap: anywhere; }
.uv-sub {
  display: flex; align-items: flex-start; gap: 6px; margin: 0; font-size: 12.5px; line-height: 18px;
  color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; font-variant-numeric: tabular-nums;
}
.uv-sub > [data-state] { flex: none; margin-top: 4px; }
.uv-sub > [data-state=ongoing] { margin-top: 2px; }
.uv-sub[role=alert] { color: var(--dsw-alias-label-primary); }
.uv-running { flex-wrap: wrap; }
.uv-running .uv-message { gap: 6px; font-size: inherit; line-height: inherit; }
.uv-progress { position: absolute; inset: auto 0 -9px; display: block; appearance: none; width: 100%; height: 2px; border: 0; background: var(--dsw-alias-bg-module-platform); }
.uv-progress::-webkit-progress-bar { background: transparent; }
.uv-progress::-webkit-progress-value { background: var(--dsw-alias-state-business-primary); }
.uv-beside { position: relative; grid-area: 1 / 2; display: flex; align-self: start; justify-self: end; }
/* Outside the flow, so that coming and going moves nothing. It shows once the heading has made room. */
.uv-link { position: absolute; inset-inline-end: calc(100% + 8px); width: max-content; }
:is(.uv-beside > [aria-pressed=true], .uv-start-switch[aria-expanded=true]) { background: var(--dsw-alias-interactive-bg-active); }
.uv-main { grid-area: 2 / 1 / auto / -1; display: flex; flex-direction: column; min-width: 0; }
/* One value moves the heading, the list and the column, so they cannot drift apart. Two equal halves 32px apart when open.
   max-content keeps the buttons whole. An automatic minimum gives way when the track is almost closed. */
.dsh-universe[data-beside] {
  grid-template: auto 1fr / minmax(0, 1fr) minmax(max-content, calc(var(--uv-split) * (50% - 16px))); align-items: start; column-gap: calc(12px + var(--uv-split) * 20px);
  --uv-pane: calc(100dvh - var(--uv-head) - 32px);
}
.dsh-universe[data-beside] > .uv-main { min-height: var(--uv-pane); margin-inline-end: calc(var(--uv-split) * (50% + 16px)); }
/* What stands above the list wraps at its own points on the way. Its height goes straight from one end to the other. */
.uv-main > [data-sliding] { --uv-split: inherit; height: calc(var(--uv-folded) + var(--uv-split) * (var(--uv-halved) - var(--uv-folded))); }
.uv-start[data-sliding] { overflow: clip; }
.uv-beside { --uv-link: clamp(0, var(--uv-split) * 2 - 1, 1); }
.uv-link { opacity: var(--uv-link); }
/* The column scrolls on its own, so any setting can sit next to any plugin. */
.uv-aside {
  grid-area: 2 / 1 / auto / -1; justify-self: end; width: calc(var(--uv-split) * (50% - 16px)); opacity: var(--uv-split); position: sticky; top: calc(var(--uv-head) + 8px);
  display: flex; flex-direction: column; box-sizing: border-box; min-width: 0;
  max-height: clamp(240px, calc(var(--uv-fill, 100dvh) - 24px), var(--uv-pane)); overflow: hidden;
  border: .5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-panel); background: var(--dsw-alias-bg-layer-2);
}
/* The settings keep their full width while the column slides over them. The 2px leave room for its border. */
.uv-aside > * { min-width: calc(var(--uv-half, 0px) - 2px); }
.uv-pane { box-sizing: border-box; flex: 1; min-height: 0; padding: 20px 20px 0; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; }
.uv-pane::after { content: ''; display: block; height: 20px; }
/* While linked, the buttons and the column stay on screen at the place where the page put them. An empty last row reaches into the
   margin below the page: at the end of the list the column would otherwise be pushed up. It adds no height, so nothing moves. */
.dsh-universe[data-linked] { grid-template-rows: auto 1fr 12px; margin-bottom: -28px; }
.dsh-universe[data-linked] > .uv-beside { grid-row: 1 / 3; position: sticky; top: var(--uv-hold, 0px); }
.dsh-universe[data-linked] > .uv-aside { grid-row: 2 / 4; top: var(--uv-hold-column, 0px); }
.uv-aside > .uv-unfold { flex: none; }
/* Two lines fit from the start, so a longer answer does not push the settings down. */
.uv-linked {
  display: flex; align-items: center; gap: 8px; min-height: 36px; margin: 0; padding: 6px 20px; border-bottom: .5px solid var(--dsw-alias-border-l3);
  font-size: 12.5px; line-height: 18px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
}
.uv-linked > svg { flex: none; }
/* In reach while the list scrolls beneath it. On a narrow page the views scroll away and only the search box stays. */
.uv-tools {
  position: sticky; top: calc(var(--uv-head) - 8px - var(--uv-lead, 0px)); z-index: 3; box-sizing: border-box;
  display: flex; flex-wrap: wrap; align-content: start; align-items: center; gap: 8px; margin-block: -8px 4px; padding-block: 8px;
}
/* Rows reach 8px past the column on both sides, and the views 9px. */
.uv-tools::before { content: ''; position: absolute; inset: 0 -8px 0 -9px; z-index: -1; background: var(--dsw-alias-bg-base); }
.uv-tools[data-under]:not(:has(> .uv-places))::before, .uv-places { border-bottom: .5px solid var(--dsw-alias-border-l3); }
.uv-places {
  position: absolute; inset: 100% -8px auto -9px; display: flex; gap: 2px; padding-bottom: 6px; background: var(--dsw-alias-bg-base);
  overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none;
}
.uv-places button {
  flex: none; height: 28px; padding: 0 9px; border: 0; border-radius: var(--dsw-radius-sm); background: none;
  font: inherit; font-size: 12.5px; color: var(--dsw-alias-label-tertiary); white-space: nowrap; cursor: pointer;
}
.uv-places button[aria-current] { font-weight: 500; color: var(--dsw-alias-label-primary); }
:is(.uv-places button, .uv-region):focus-visible { ${ring} outline-offset: -2px; }
.uv-views { display: flex; flex-wrap: wrap; order: -1; gap: 4px; margin-inline: -9px 4px; }
.uv-choice { padding-inline: 9px; color: var(--dsw-alias-label-secondary); }
.uv-choice:is([aria-pressed=true], [aria-current]) { color: var(--dsw-alias-label-primary); font-weight: 600; background: var(--dsw-alias-interactive-bg-active); }
.uv-dot { flex: none; width: 6px; height: 6px; margin-inline-end: 6px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-state-warn-primary); }
/* Search and its filter wrap together, never the filter alone. */
.uv-find { display: flex; flex: 1 1 260px; align-items: center; gap: 8px; min-width: 0; }
.uv-find > :last-child { flex: none; }
.uv-search { position: relative; display: flex; flex: 1; align-items: center; min-width: 0; }
.uv-input { flex: 1; min-width: 0; padding-inline-end: 34px; }
.uv-input input::-webkit-search-cancel-button { display: none; }
.uv-clear { position: absolute; inset-inline-end: 3px; width: 28px; padding: 0; color: var(--dsw-alias-label-secondary); }
.uv-filter { gap: 6px; max-width: 200px; }
.uv-filter[data-active] { background: var(--dsw-alias-interactive-bg-active); }
.uv-filter span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.uv-view { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.uv-view[hidden] { display: none; }
/* Results from the search plugin show their Enter hint only while the field has focus. */
.uv-tools:has(.uv-input input:focus) ~ .uv-view { --dsh-search-focus: visible; }
.uv-alert { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.uv-alert > span:not([data-state]) { flex: 1; min-width: 0; }

.uv-group { min-width: 0; }
.uv-group-title { display: flex; margin: 0 0 4px; font-size: 14px; line-height: 22px; font-weight: 500; }
.uv-group[data-quiet] > .uv-group-title { font-weight: 400; color: var(--dsw-alias-label-secondary); }
.uv-fold {
  display: flex; align-items: center; margin: 0; padding: 0; border: 0; border-radius: var(--dsw-radius-xs); background: none;
  color: inherit; font: inherit; text-align: start; cursor: pointer;
}
.uv-fold:focus-visible { ${ring} outline-offset: 2px; }
.uv-fold .uv-chevron { margin-inline-start: 4px; }
.uv-count { margin-inline-start: 6px; font-weight: 400; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.uv-chevron { display: inline-flex; flex: none; color: var(--dsw-alias-label-tertiary); }
.uv-chevron .uv-turned { transform: rotate(180deg); }
.uv-chevron .uv-lowered { transform: rotate(90deg); }

.uv-list, .uv-changes { margin: 0; padding: 0; list-style: none; }
.uv-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
.uv-row { min-width: 0; margin-inline: -8px; }
.uv-card { position: relative; display: flex; align-items: center; gap: 8px 12px; min-width: 0; padding: 8px; border-radius: var(--dsw-radius-xl); scroll-margin-block: calc(var(--uv-head) + var(--uv-tools, 52px) + 36px) 72px; }
.uv-open, .uv-static { display: flex; flex: 1 1 200px; align-items: center; gap: 14px; min-width: 0; margin: 0; padding: 0; text-align: start; }
.uv-open { border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
/* The whole card opens the row. Sibling controls stay above it with their own targets. */
.uv-open::after { content: ''; position: absolute; inset: 0; border-radius: var(--dsw-radius-xl); }
:is(.uv-open, .uv-static):focus-visible { outline: none; }
.uv-open:focus-visible::after { ${ring} outline-offset: -2px; }
.uv-card > :is(.uv-check, .uv-action) { position: relative; z-index: 1; flex: none; }
/* A read-only state is part of the row. Only real controls take the pointer away from it. */
.uv-action { display: inline-flex; align-items: center; gap: 8px; pointer-events: none; }
.uv-action > :not([data-tone]) { pointer-events: auto; }
/* Keep a readable title when the badge shares a narrow column with a long action. */
.uv-card:has(> .uv-action > [data-workflow]) { flex-wrap: wrap; gap: 4px 8px; }
.uv-card:has(> .uv-action > [data-workflow]) > :is(.uv-open, .uv-static) { flex-basis: 136px; }
.uv-action:has(> [data-workflow]) { margin-inline-start: auto; max-width: 100%; flex-wrap: wrap; justify-content: flex-end; }
.uv-action:has(> [data-workflow]) > button { max-width: 100%; height: auto; min-height: 28px; white-space: normal; overflow-wrap: anywhere; }
/* As large as the native switch that takes its place later, so that the badges beside both form one column. Longer words widen it.
   Search results show the same button outside .uv-action. */
.dsh-universe .uv-install.uv-install { position: relative; min-width: 36px; height: auto; min-height: 20px; padding: 0 6px; border: 0; vertical-align: top; }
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
/* What a row unfolds lines up with its text. The search plugin leaves this part to Universe. */
.uv-inside { padding: 16px 8px 20px 62px; }
.uv-inside > div { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.uv-leave { align-self: flex-start; gap: 4px; }
.uv-facts { display: grid; grid-template-columns: fit-content(45%) minmax(0, 1fr); gap: 6px 16px; margin: 0; font-size: 13px; line-height: 18px; }
.uv-facts > div { display: contents; }
.uv-facts dt { color: var(--dsw-alias-label-tertiary); }
.uv-facts dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
.uv-facts code { font-family: var(--dsw-font-family-code, ui-monospace, monospace); font-size: 12px; }
.uv-message { display: flex; align-items: flex-start; gap: 8px; margin: 0; font-size: 13px; line-height: 20px; }
.uv-message > [data-state] { flex: none; margin-top: 5px; }
.uv-message > [data-state=ongoing] { margin-top: 3px; }
:is(.dsh-universe, .uv-dialog) .uv-diagnostic {
  flex-basis: 100%; box-sizing: border-box; margin: 0; padding: 6px 10px; max-height: 140px; overflow: auto;
  white-space: pre-wrap; overflow-wrap: anywhere; border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-bg-module-platform);
  border-inline-start: 2px solid var(--dsw-alias-state-error-primary, var(--dsw-alias-state-warn-primary));
  color: var(--dsw-alias-label-secondary); font-family: var(--dsw-font-family-code, ui-monospace, monospace);
  font-size: 12px; line-height: 17px;
}
.uv-row > .uv-diagnostic { margin: 2px 8px 10px 62px; }
.uv-note { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-tertiary); }
.uv-incompatible { display: flex; flex-direction: column; gap: 12px; margin-top: 8px; padding-top: 16px; border-top: .5px solid var(--dsw-alias-border-l2); }
.uv-incompatible-heading { margin: 0; font-size: 12px; line-height: 18px; font-weight: 500; color: var(--dsw-alias-label-tertiary); }
.uv-view { --ap-bottom-inset: calc(-1 * var(--uv-foot)); }
.uv-bar {
  position: sticky; bottom: calc(12px - var(--uv-foot)); z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px 8px;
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

[data-uv-bulk=actions] { border-top: .5px solid var(--dsw-alias-border-l2); padding-block: 12px; }
[data-uv-bulk=actions] .uv-fold { min-height: 32px; }
.uv-bulk-row { display: flex; align-items: center; gap: 12px; padding-block: 8px; overflow-wrap: anywhere; }
.uv-bulk-row > button { flex: none; max-width: 45%; height: auto; min-height: 28px; }
.uv-bulk-row > [data-uv-bulk=remove]:enabled, .uv-bulk-status:is([data-outcome=failed], [data-outcome=verify], [data-outcome=stale]) { color: var(--dsw-alias-state-error-primary); }
.uv-bulk-dialog { overflow-wrap: anywhere; }
.uv-bulk-dialog .uv-facts { grid-template-columns: fit-content(45%) minmax(0, 1fr); }
.uv-bulk-dialog .uv-progress { position: static; height: 4px; border-radius: var(--dsw-radius-xs); }
.uv-bulk-dialog .uv-changes > li { row-gap: 2px; }
.uv-bulk-status { flex-basis: 100%; font-size: 13px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
[data-uv-bulk=management] { display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: .5px solid var(--dsw-alias-border-l2); }
.uv-bulk-footer { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; min-width: 0; }
.uv-bulk-footer > button { height: auto; min-height: 36px; max-width: 100%; }
.uv-bulk-footer .uv-bulk-danger:enabled { --dsw-alias-button-primary-fill: var(--dsw-alias-state-error-primary); --dsw-alias-button-primary-hover: color-mix(in srgb, var(--dsw-alias-state-error-primary) 90%, var(--dsw-alias-label-primary)); }
.uv-bulk-footer .uv-bulk-danger:disabled { color: var(--dsw-alias-label-tertiary); background: var(--dsw-alias-bg-module-platform); opacity: 1; }

@media (hover: hover) {
  .uv-card:has(> .uv-open):hover, .uv-places button:hover { background: var(--dsw-alias-interactive-bg-hover); }
  .uv-region:enabled:hover { border-color: var(--uv-lit); background: color-mix(in srgb, var(--uv-lit) 10%, transparent); }
  .uv-where:hover { text-decoration: underline; }
}
.uv-card:has(> .uv-open:active) { background: var(--dsw-alias-interactive-bg-active); }
@media (max-width: 520px) {
  .uv-inside { padding-inline-start: 8px; }
  .uv-start-word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
@media (pointer: coarse) {
  .uv-choice { min-height: 36px; }
  .uv-places button { height: 36px; }
  .uv-input input { font-size: 16px; }
  .uv-install::before { content: ''; position: absolute; inset: -8px 0; }
}
/* Folds and the side column move both ways, at the pace of the native dialogs and the native sidebar. Arriving content fades.
   useSettled waits for the end. */
@keyframes uv-fade { from { opacity: 0; } }
@keyframes uv-rise { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: no-preference) {
  .dsh-universe, .uv-dialog { --uv-motion: var(--ds-transition-duration, .2s) var(--ds-ease-in-out, cubic-bezier(.4, 0, .2, 1)); }
  .uv-chevron svg { transition: transform .16s ease; }
  .uv-progress::-webkit-progress-value { transition: inline-size .2s ease; }
  .uv-card { transition: background-color .12s ease; }
  .uv-region { transition: background-color .12s ease, border-color .12s ease; }
  .uv-start:not([data-sliding]), .uv-places, .uv-alert, .uv-view > * { animation: uv-fade var(--uv-motion); }
  .uv-view > .uv-bar { animation-name: uv-rise; }
  .dsh-universe { transition: --uv-split var(--ds-transition-duration-slow, .3s) var(--ds-ease-in-out, cubic-bezier(.4, 0, .2, 1)); }
  .uv-pane { transition: opacity var(--uv-motion); }
  .uv-unfold { interpolate-size: allow-keywords; transition: height var(--uv-motion), opacity var(--uv-motion); }
  /* At rest nothing clips the menus and focus rings of the settings inside. */
  .uv-unfold:is([inert], [data-opening]) { overflow-y: clip; }
  .uv-unfold[inert] { height: 0; opacity: 0; }
  @starting-style {
    .uv-unfold[data-opening] { height: 0; opacity: 0; }
    /* A column that is there from the start fades in like the list. One that slides in is already moving. */
    .uv-aside[data-settled] > .uv-pane { opacity: 0; }
  }
}

/* ---- The map, above the tools. The keyboard still reaches the tools first. ---- */
.uv-start { order: -1; margin-bottom: 16px; }
/* On a wide page the map takes half of it, so it stays where it is when the Profile column slides in beside it. */
.uv-map { --uv-lit: var(--dsw-alias-state-business-primary, #4d6bfe); position: relative; max-width: 400px; }
.dsh-universe[data-wide] .uv-map { max-width: none; width: var(--uv-half); }
.uv-map > svg { display: block; width: 100%; height: auto; }
.uv-region {
  position: absolute; display: grid; place-items: center; box-sizing: border-box; padding: 0; border: 1.5px solid transparent;
  border-radius: 8px; background: none; color: inherit; font: inherit; cursor: pointer;
}
.uv-region:disabled { cursor: default; }
.uv-region > span {
  max-width: 100%; padding: 0 6px; border-radius: 9px; background: var(--dsw-alias-bg-base); box-shadow: 0 0 0 .5px var(--dsw-alias-border-l3);
  font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
}
.uv-region:disabled > span { color: var(--dsw-alias-label-disabled, var(--dsw-alias-label-tertiary)); }
.uv-region[data-near] { border-color: color-mix(in srgb, var(--uv-lit) 45%, transparent); background: color-mix(in srgb, var(--uv-lit) 10%, transparent); }
.uv-region[data-lit] { border-color: var(--uv-lit); background: color-mix(in srgb, var(--uv-lit) 16%, transparent); }
.uv-region[data-lit] > span { background: var(--uv-lit); box-shadow: none; color: var(--dsw-alias-bg-base); }
.uv-map-frame { fill: var(--dsw-alias-bg-base, Canvas); stroke: var(--dsw-alias-border-l2, color-mix(in srgb, currentColor 20%, transparent)); }
.uv-map-pane { fill: var(--dsw-alias-bg-module-platform, color-mix(in srgb, currentColor 5%, transparent)); }
.uv-map-bar { fill: color-mix(in srgb, currentColor 9%, transparent); }
.uv-map-strong { fill: color-mix(in srgb, currentColor 18%, transparent); }
.uv-map-box { fill: var(--dsw-alias-bg-base, Canvas); stroke: var(--dsw-alias-border-l2, color-mix(in srgb, currentColor 22%, transparent)); }

/* ---- The place of a plugin, and the filter ---- */
.uv-where { position: relative; z-index: 1; font-size: 11.5px; font-weight: 400; color: var(--dsw-alias-state-business-primary, #4d6bfe); }

.uv-filter-wrap { position: relative; flex: none; }
.uv-filter-pop {
  position: absolute; inset-inline-end: 0; top: calc(100% + 6px); z-index: 30;
  box-sizing: border-box; width: min(376px, calc(100vw - 32px)); padding: 10px 12px; border-radius: var(--dsw-radius-xl, 14px);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, #fff));
  border: 1px solid var(--dsw-alias-border-l2); box-shadow: var(--dsw-elevation-prominent, 0 14px 40px rgba(0,0,0,.16));
}
.uv-filter-tabs { display: inline-flex; gap: 2px; padding: 2px; margin-bottom: 8px; border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-module-platform); }
.uv-filter-tabs button {
  border: 0; border-radius: var(--dsw-radius-sm, 6px); padding: 4px 10px; font: inherit; font-size: 12px;
  background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
.uv-filter-tabs button[aria-selected="true"] {
  background: var(--dsw-alias-bg-base, Canvas); color: var(--dsw-alias-label-primary); box-shadow: 0 0 0 1px var(--dsw-alias-border-l2);
}
.uv-filter-list { display: flex; flex-direction: column; max-height: 300px; overflow: auto; }
.uv-filter-sec { font-size: 11.5px; color: var(--dsw-alias-label-tertiary); padding: 6px 8px 2px; }
.uv-filter-list button, .uv-filter-foot button {
  border: 0; background: none; text-align: start; padding: 6px 8px; border-radius: var(--dsw-radius-sm, 6px);
  font: inherit; font-size: 13px; color: var(--dsw-alias-label-primary); cursor: pointer;
}
.uv-filter-list button[aria-checked="true"] { font-weight: 600; color: var(--dsw-alias-state-business-primary, #4d6bfe); }
@media (hover: hover) { .uv-filter-list button:hover, .uv-filter-foot button:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.uv-filter-sep { border: 0; border-top: 1px solid var(--dsw-alias-border-l2); margin: 4px 0; }
.uv-filter-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.uv-chip {
  height: 25px; padding: 0 8px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base, Canvas); color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer;
}
.uv-chip[aria-checked=true] { border-color: var(--dsw-alias-state-business-primary, #4d6bfe); color: var(--dsw-alias-state-business-primary, #4d6bfe); background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4d6bfe) 10%, transparent); }
.uv-filter-foot { margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--dsw-alias-border-l2); }
`

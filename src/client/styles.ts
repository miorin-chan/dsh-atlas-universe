// Align with the native Plugins version list. Keep the page's own viewport and scroll container.
export const styles = `
.dsh-universe {
  container: universe / inline-size;
  min-width:0; color:var(--dsw-alias-label-primary); font-size:14px; line-height:1.5; overflow-wrap:anywhere;
  --uv-line: .5px solid var(--dsw-alias-border-l3);
  --uv-focus: var(--dsw-alias-state-business-primary);
}
.dsh-universe * {box-sizing:border-box;min-width:0}
.dsh-universe :is(button,input,summary,label) {cursor:pointer}
.dsh-universe :is(button,input):disabled {opacity:.52;cursor:default}
.dsh-universe :focus-visible {outline:2px solid var(--uv-focus);outline-offset:2px}
.dsh-universe :is(h2,h3,h4,p) {margin:0}
.dsh-universe h2 {font-size:18px;line-height:26px;font-weight:600;margin-bottom:14px}
.dsh-universe h3 {font-size:16px;line-height:24px;font-weight:600}
.dsh-universe h4 {font-size:14px;font-weight:600;line-height:22px}
.dsh-universe section {margin-block:22px 10px}
.dsh-universe p,.dsh-universe [role=alert] {margin-block:12px}
.dsh-universe small {display:block;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);font-weight:400;margin-top:3px}
.dsh-universe button {border:var(--uv-line);background:transparent;color:inherit;border-radius:10px;padding:6px 12px;font:inherit;font-size:13px;font-weight:500;white-space:normal;max-width:100%}
.dsh-universe button.uv-primary {background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);border-color:transparent}
.dsh-universe button:is(.uv-head,.uv-group) {padding:10px 4px;text-align:start;font-size:14px;border:0}
.dsh-universe button.uv-group {font-weight:600}
.dsh-universe .uv-group span {color:var(--dsw-alias-label-secondary);margin-inline:3px;font-weight:400}
.dsh-universe .uv-group span:first-child,.dsh-universe .uv-head>span:last-child {font-size:17px;line-height:1}
.dsh-universe .uv-row,.dsh-universe .uv-line,.dsh-universe .uv-footer,.dsh-universe label {display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dsh-universe .uv-line {justify-content:space-between;flex:1;gap:4px 12px}
.dsh-universe .uv-head {display:flex;align-items:center;gap:12px;min-height:64px;flex:1}
.dsh-universe .uv-head img {object-fit:contain;flex:none}
.dsh-universe .uv-grow {flex:1 1 auto}
.dsh-universe .uv-end {justify-content:flex-end}
.dsh-universe .uv-version {font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);font-size:13px}
.dsh-universe .uv-member,.dsh-universe .uv-change {border-top:var(--uv-line)}
.dsh-universe .uv-change {padding-block:12px}
.dsh-universe .uv-member>.uv-row {padding:2px 6px}
.dsh-universe .uv-detail {padding:12px 16px;background:var(--dsw-alias-bg-module-platform);border-radius:12px;line-height:1.8;font-size:13px;margin:0 2px 12px}
.dsh-universe .uv-detail .uv-row {margin-top:12px}
.dsh-universe input[type=checkbox] {width:17px;height:17px;margin:3px;flex:none;accent-color:var(--dsw-alias-brand-primary)}
.dsh-universe .uv-footer {position:sticky;bottom:0;z-index:1;padding:12px 2px;background:var(--dsw-alias-bg-base);border-top:var(--uv-line);margin-top:18px}
.dsh-universe progress {margin-block:14px;accent-color:var(--dsw-alias-brand-primary);height:7px}
.dsh-universe .uv-error {color:var(--dsw-alias-state-error-primary)}
.dsh-universe .uv-success {color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 50%,var(--dsw-alias-label-primary))}
.dsh-universe .uv-warning {color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 60%,var(--dsw-alias-label-primary))}
.dsh-universe dialog {margin:auto;width:min(500px,calc(100vw - 32px));max-height:calc(100dvh - 32px);color:inherit;background:var(--dsw-alias-bg-layer-1);border:var(--uv-line);padding:20px;border-radius:20px;overflow:auto}
.dsh-universe dialog[open] {display:flex;flex-direction:column;gap:16px}
.dsh-universe dialog::backdrop {background:color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent)}
.dsh-universe dialog .uv-scroll {overflow:auto;overscroll-behavior:contain;padding:4px}
.dsh-universe dialog label {flex-wrap:nowrap}
.dsh-universe dialog h4 {margin-bottom:8px}
.dsh-universe .uv-search {display:flex;align-items:center;gap:8px;padding-inline:12px;color:var(--dsw-alias-label-secondary);border:var(--uv-line);border-radius:12px}
.dsh-universe .uv-search:focus-within {border-color:var(--uv-focus)}
.dsh-universe .uv-search input {flex:1;cursor:text;border:0;background:none;color:var(--dsw-alias-label-primary);padding:9px 0;font:inherit;outline:none}
.dsh-universe .uv-search input::-webkit-search-cancel-button {display:none}
.dsh-universe .uv-search button {border:0;font-size:18px;line-height:1;padding:4px 6px}
.dsh-universe.uv-folds {margin-block:10px 22px}
.dsh-universe.uv-folds details {border-bottom:var(--uv-line)}
.dsh-universe.uv-folds summary {padding:12px 4px;font-weight:500}
.dsh-universe.uv-folds summary::marker,.dsh-universe.uv-folds summary span {color:var(--dsw-alias-label-secondary);font-weight:400;font-size:13px}
.dsh-universe.uv-folds summary span {margin-inline-start:6px;font-variant-numeric:tabular-nums}
.dsh-universe.uv-folds .uv-topic {margin-inline-start:16px;border:0}
.dsh-universe.uv-folds .uv-topic summary {padding-block:8px}
.dsh-universe .uv-catalog .uv-head {width:100%;padding-inline:8px}
.dsh-universe .uv-catalog .uv-grow {flex:1 1 65%}
.dsh-universe .uv-catalog .uv-version {align-self:center}
.dsh-universe .uv-preview code {font-size:12px;color:var(--dsw-alias-label-secondary)}
.dsh-universe .uv-preview:has(> .uv-change) > code {display:none}
@media(hover:hover) {
  .dsh-universe button:not(:disabled):hover {background:var(--dsw-alias-interactive-bg-hover)}
  .dsh-universe button.uv-primary:not(:disabled):hover {background:var(--dsw-alias-button-primary-hover)}
}
@container universe (max-width:480px) {
  .dsh-universe .uv-line {align-items:start;flex-direction:column}
  .dsh-universe .uv-catalog .uv-version {align-self:start}
  .dsh-universe .uv-member>.uv-row {gap:4px}
  .dsh-universe .uv-member>.uv-row>button:not(.uv-head) {margin:0 0 8px auto}
  .dsh-universe .uv-member .uv-head {flex-basis:75%;gap:7px}
  .dsh-universe .uv-footer {gap:6px}
  .dsh-universe .uv-footer .uv-grow {flex-basis:100%}
  .dsh-universe button {padding:7px 9px}
}
`

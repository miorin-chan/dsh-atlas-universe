import assert from 'node:assert/strict'
import test from 'node:test'
import { members, protectedServices } from '../lib/catalog.js'

test('catalog admits Profile by exact identity and leaves the independent recovery tool out', () => {
  for (const id of ['atlas-profile', 'compact-topbar', 'file-based-context-continuation', 'relative-turn-time', 'session-fade',
    'shortcut-swap', 'session-draft', 'session-last-interaction', 'mobile-utilities', 'plugin-utilities', 'tinyasr']) {
    assert.ok(members.has(`@miorin/dsh-${id}`), id)
  }
  for (const name of ['@miorin/dsh-atlas-dev', '@miorin/dsh-atlas-unknown', '@miorin/dsh-atlas-universe', '@miorin/dsh-global-overlay',
    '@miorin/dsh-behavior-tree', '@miorin/dsh-the-harness',
    '@miorin/dsh-agent-preset-switch', '@miorin/dsh-workspace-after-archive', '@miorin/dsh-plugin-entry', '@miorin/dsh-plugin-tab-order', '@miorin/dsh-plugin-panel-toggle',
    '@miorin/dsh-mobile-full-sidebar', '@miorin/dsh-ios-top-clearance', '@miorin/dsh-mobile-swipe-back',
    '@miorin/dsh-mobile-composer-collapse', '@miorin/dsh-mobile-composer-focus',
    '@miorin/dsh-approval-inbox', '@miorin/dsh-question-inbox', '@miorin/dsh-background-jobs-sidebar',
    '@miorin/dsh-unknown', '@other/dsh-session-draft', 'dsh-session-draft', '@miorin/dsh-session-draft@latest']) {
    assert.equal(members.has(name), false, name)
  }
})

test('protect service and model owners without excluding ordinary view plugins', () => {
  for (const name of protectedServices) assert.ok(members.has(name), name)
  for (const id of ['acp-agents', 'byo-service-hosts', 'dictation-refine', 'qwen3-asr', 'tinyasr', 'workspace-commands']) {
    assert.ok(protectedServices.has(`@miorin/dsh-${id}`), id)
  }
  for (const id of ['compact-topbar', 'session-draft', 'session-last-interaction', 'session-list-toggle', 'activity-hub']) {
    assert.equal(protectedServices.has(`@miorin/dsh-${id}`), false, id)
  }
})

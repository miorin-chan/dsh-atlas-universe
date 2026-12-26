import assert from 'node:assert/strict'
import test from 'node:test'
import { members, protectedServices } from '../lib/catalog.js'

test('catalog admits independent bundles by exact identity, including Dev and Profile', () => {
  for (const id of ['atlas-dev', 'atlas-profile', 'compact-topbar', 'the-harness', 'sidebar-shortcut-swap', 'session-draft', 'session-last-interaction']) {
    assert.ok(members.has(`@miorin/dsh-${id}`), id)
  }
  for (const name of ['@miorin/dsh-atlas-unknown', '@miorin/dsh-atlas-universe', '@miorin/dsh-global-overlay',
    '@miorin/dsh-unknown', '@other/dsh-session-draft', 'dsh-session-draft', '@miorin/dsh-session-draft@latest']) {
    assert.equal(members.has(name), false, name)
  }
})

test('protect service and model owners without excluding ordinary view plugins', () => {
  for (const name of protectedServices) assert.ok(members.has(name), name)
  for (const id of ['acp-agents', 'byo-service-hosts', 'local-instruct-models', 'qwen3-asr', 'the-harness']) {
    assert.ok(protectedServices.has(`@miorin/dsh-${id}`), id)
  }
  for (const id of ['compact-topbar', 'session-draft', 'session-last-interaction', 'session-list-toggle', 'background-jobs-sidebar']) {
    assert.equal(protectedServices.has(`@miorin/dsh-${id}`), false, id)
  }
})

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { PLATFORMS } from '../src/lib/platform.ts'

export const locales = ['en', 'zh', 'ja', 'de', 'es', 'fr', 'pt', 'ru'] as const
export const prefix = '@miorin/dsh-'

const explanation = z.record(z.enum(locales), z.string().trim().min(1)).superRefine((text, ctx) => {
  for (const locale of locales) {
    if (locale !== 'en' && text[locale] === text.en) {
      ctx.addIssue({ code: 'custom', path: [locale], message: 'Translation repeats English' })
    }
  }
})

// Platforms, maturity and changes to everyday use are independent. Omit flags that do not apply.
const pluginFlags = z.strictObject({
  // One fixed order keeps the icons in the same place everywhere. A plugin for every platform has no flag.
  platforms: z.array(z.enum(PLATFORMS)).min(1).refine(list => list.every((id, i) => !i || PLATFORMS.indexOf(list[i - 1]) < PLATFORMS.indexOf(id)),
    { message: `Expected unique platforms in the order ${PLATFORMS.join(', ')}` }).optional(),
  workflowImpact: explanation.optional(),
  experimental: z.literal(true).optional(),
})

function readJson(path: string) {
  const source = readFileSync(path, 'utf8')
  try { return JSON.parse(source) }
  catch (cause) { throw new Error(`Invalid JSON in ${path}`, { cause }) }
}

/** Flags are independent of membership in the installation and update catalog. */
export function readPluginFlags(plugins: string) {
  const flags = new Map<string, z.infer<typeof pluginFlags>>()
  const dirs = readdirSync(plugins, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name.startsWith('dsh-'))
    .map(entry => entry.name).sort()
  for (const dir of dirs) {
    const path = join(plugins, dir, 'atlas/settings.json')
    if (!existsSync(path)) continue
    const id = dir.slice('dsh-'.length)
    const owner = prefix + id
    if (!/^[a-z0-9-]+$/.test(id) || readJson(join(plugins, dir, 'package.json'))?.name !== owner) {
      throw new Error(`Wrong package for ${path}`)
    }
    // Profile owns the settings and preferences. Universe only consumes package metadata.
    const result = z.object({
      version: z.literal(1), owner: z.literal(owner), flags: pluginFlags.optional(),
    }).safeParse(readJson(path))
    if (!result.success) throw new Error(`${path}\n${z.prettifyError(result.error)}`)
    if (result.data.flags && Object.keys(result.data.flags).length) flags.set(id, result.data.flags)
  }
  return flags
}

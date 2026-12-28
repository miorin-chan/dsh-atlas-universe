import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'

export const locales = ['en', 'zh', 'ja', 'de', 'es', 'fr', 'pt', 'ru'] as const
export const prefix = '@miorin/dsh-'

const workflow = z.strictObject({
  version: z.literal(1),
  text: z.record(z.enum(locales), z.string().trim().min(1)),
})

function readJson(path: string) {
  const source = readFileSync(path, 'utf8')
  try { return JSON.parse(source) }
  catch (cause) { throw new Error(`Invalid JSON in ${path}`, { cause }) }
}

/** A notice can belong to a plugin outside the installation and update catalog. */
export function readWorkflows(plugins: string) {
  const notices = new Map<string, z.infer<typeof workflow>['text']>()
  const dirs = readdirSync(plugins, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name.startsWith('dsh-'))
    .map(entry => entry.name).sort()
  for (const dir of dirs) {
    const path = join(plugins, dir, 'atlas/workflow.json')
    if (!existsSync(path)) continue
    const id = dir.slice('dsh-'.length)
    if (!/^[a-z0-9-]+$/.test(id) || readJson(join(plugins, dir, 'package.json'))?.name !== prefix + id) {
      throw new Error(`Wrong package for ${path}`)
    }
    const result = workflow.safeParse(readJson(path))
    if (!result.success) throw new Error(`${path}\n${z.prettifyError(result.error)}`)
    const { text } = result.data
    for (const locale of locales) {
      if (locale !== 'en' && text[locale] === text.en) throw new Error(`${path}: text.${locale} repeats English`)
    }
    notices.set(id, text)
  }
  return notices
}

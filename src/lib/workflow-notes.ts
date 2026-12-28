import { workflowText, type Language } from './discovery-data.js'
import { langOf } from './surfaces.js'
import type { WorkflowId } from './package-flags.js'
import type { Platform } from './platform.js'

const heading: Record<Language, string> = {
  en: 'Heads up', zh: '须知', ja: '留意点', de: 'Hinweis',
  es: 'Aviso', fr: 'À savoir', pt: 'Aviso', ru: 'Важно',
}

export const experimentalLabel: Record<Language, string> = {
  en: 'Experimental', zh: '实验性', ja: '試験的', de: 'Experimentell',
  es: 'Experimental', fr: 'Expérimental', pt: 'Experimental', ru: 'Экспериментальный',
}

const everywhere = (name: string): Record<Language, string> =>
  ({ en: name, zh: name, ja: name, de: name, es: name, fr: name, pt: name, ru: name })

export const platformLabel: Readonly<Record<Platform, Record<Language, string>>> = {
  mobile: {
    en: 'Mobile', zh: '移动端', ja: 'モバイル', de: 'Mobilgeräte',
    es: 'Móvil', fr: 'Mobile', pt: 'Celular', ru: 'Мобильные устройства',
  },
  macos: everywhere('macOS'), windows: everywhere('Windows'), linux: everywhere('Linux'),
}

const platformHeading: Record<Language, (names: readonly string[]) => string> = {
  en: names => `Made for ${names.join(', ')}`, zh: names => `面向平台：${names.join('、')}`,
  ja: names => `対象プラットフォーム：${names.join('、')}`, de: names => `Für ${names.join(', ')}`,
  es: names => `Para ${names.join(', ')}`, fr: names => `Pour ${names.join(', ')}`,
  pt: names => `Para ${names.join(', ')}`, ru: names => `Для платформ: ${names.join(', ')}`,
}

/** One sentence for a row of platform icons, which show no words of their own. */
export function platformNote(platforms: readonly Platform[], locale: string) {
  const language = langOf(locale)
  return platformHeading[language](platforms.map(id => platformLabel[id][language]))
}

export function workflowNotice(id: WorkflowId, locale: string) {
  const language = langOf(locale)
  return { label: heading[language], text: workflowText[id][language] }
}

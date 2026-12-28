import { workflowText, type Language } from './discovery-data.js'
import { langOf } from './surfaces.js'
import type { WorkflowId } from './package-flags.js'

const heading: Record<Language, string> = {
  en: 'Heads up', zh: '须知', ja: '留意点', de: 'Hinweis',
  es: 'Aviso', fr: 'À savoir', pt: 'Aviso', ru: 'Важно',
}

export const experimentalLabel: Record<Language, string> = {
  en: 'Experimental', zh: '实验性', ja: '試験的', de: 'Experimentell',
  es: 'Experimental', fr: 'Expérimental', pt: 'Experimental', ru: 'Экспериментальный',
}

export function workflowNotice(id: WorkflowId, locale: string) {
  const language = langOf(locale)
  return { label: heading[language], text: workflowText[id][language] }
}

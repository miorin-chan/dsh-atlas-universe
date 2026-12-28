import { workflowText, type Language } from './discovery-data.js'
import { langOf } from './surfaces.js'
import type { WorkflowId } from './workflow.js'

const heading: Record<Language, string> = {
  en: 'Heads up', zh: '须知', ja: '留意点', de: 'Hinweis',
  es: 'Aviso', fr: 'À savoir', pt: 'Aviso', ru: 'Важно',
}

export function workflowNotice(id: WorkflowId, locale: string) {
  const language = langOf(locale)
  return { label: heading[language], text: workflowText[id][language] }
}

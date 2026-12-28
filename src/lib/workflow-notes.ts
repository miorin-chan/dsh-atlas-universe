import { workflowText, type Language } from './discovery-data.js'
import { langOf } from './surfaces.js'
import type { WorkflowId } from './workflow.js'

const heading: Record<Language, string> = {
  zh: '工作流显著改变', en: 'Major workflow change', ja: '操作手順の大きな変更',
  de: 'Deutliche Änderung des Arbeitsablaufs', es: 'Cambio importante en el flujo de trabajo',
  fr: 'Changement majeur du mode de travail', pt: 'Mudança significativa no fluxo de trabalho',
  ru: 'Существенное изменение порядка работы',
}

export function workflowNotice(id: WorkflowId, locale: string) {
  const language = langOf(locale)
  return { label: heading[language], text: workflowText[id][language] }
}

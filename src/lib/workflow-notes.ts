import { workflowText, type Language } from './discovery-data.js'
import { langOf } from './surfaces.js'
import type { WorkflowId } from './workflow.js'

const heading: Record<Language, string> = {
  zh: '工作方式变化', en: 'Workflow change', ja: '操作の変更点', de: 'Geänderter Ablauf',
  es: 'Cambio en el flujo de trabajo', fr: 'Changement de fonctionnement',
  pt: 'Mudança no fluxo de trabalho', ru: 'Изменение порядка работы',
}

export function workflowNotice(id: WorkflowId, locale: string) {
  const language = langOf(locale)
  return { label: heading[language], text: workflowText[id][language] }
}

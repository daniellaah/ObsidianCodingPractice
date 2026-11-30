import { PRACTICE_SCOPES } from './problem-lists'
import { MIX_POLICIES, NEW_POLICIES, REVIEW_POLICIES, type Limits } from './model'

export const fieldNames = ['problem_id', 'title', 'source', 'difficulty', 'patterns', 'subpatterns', 'companies', 'problem_sets',
  'practice_log', 'last_practiced', 'next_review', 'review_interval', 'practice_count', 'practice_status', 'suspended'] as const
export type Field = typeof fieldNames[number]
export type Fields = Record<Field, string>
export const yamlKey = (name: string) => /^[a-z_][a-z_0-9]*$/i.test(name) && !/^(true|false|null)$/i.test(name) ? name : JSON.stringify(name)
export const defaultFields = Object.fromEntries(fieldNames.map(key => [key, key])) as Fields
const previousPracticeHead = 'Practice {{title}} with me. Ask for my approach first. Give one small hint at a time when I get stuck. Review the code and explanation I actually provide.'
  + '\n\nProblem ID: {{id}}\nNote: {{path}}\nLink: {{url}}\nPractice date: {{date}}\n\nRead the Problem section. Keep the saved solution and sub-pattern hidden until I choose an approach. '
/** Earlier versions asked the chat to write the rating into the note. Saved prompts still equal to it are upgraded. */
const legacyPracticePrompt = previousPracticeHead + 'When I say 整理, add observations and my original code under the practice date in Practice History. If I have rated this session, extend that entry. Otherwise include one `- Rating:` line.'
const previousPracticePrompt = previousPracticeHead + 'When I say 整理, write what I learned, my mistakes and my original code into this note, in any format. Leave the note properties alone: I rate the practice in the Coding Practice plugin, which keeps the practice_log and review dates.'
const previousDefaults = {
  zh: [
    '请和我一起练习 {{title}}.',
    '题目链接: {{url}}\n题目 ID: {{id}}\n笔记文件: {{path}}',
    '练习时, 让我先独立思考. 需要核对题意时, 只参考笔记的 `# Problem` 部分. 除非我明确要求, 否则不要给提示, 也不要用问题暗示解法, 指出代码错误或提醒我遗漏的边界条件. 我提问时, 只回答我问的内容. 如果我说 "给个提示", 一次只给一个小提示, 然后等我继续.',
    '当我明确说 "整理" 时, 请根据我在本轮对话中给出的思路, 代码和解释, 整理有具体依据的错误或理解漏洞. 每个问题用一条简短的第一人称笔记, 写清楚我当时错在哪里, 以及下次可以怎么判断或检查. 相同原因导致的问题合并记录. 如果没有发现明确问题, 直接告诉我即可.',
    '将复盘条目追加到 {{path}} 的 `# Practice History` 下, 放在 `## {{date}}` 小节中. 缺少标题时按层级创建. 当天已有记录时, 只追加新内容. 除非我另有要求, 保留文件中所有已有内容和笔记属性.',
  ].join('\n\n'),
  en: [
    'Practice {{title}} with me.',
    'Problem link: {{url}}\nProblem ID: {{id}}\nNote file: {{path}}',
    'Give me time to think independently. If you need to check the problem statement, read only the `# Problem` section of the note. Unless I explicitly ask, hold back hints, leading questions, corrections, and reminders about missed edge cases. When I ask a question, answer only that question. If I ask for a hint, give me one small hint and wait.',
    'When I explicitly say "summarize" or "整理", review the reasoning, code, and explanations I shared in this conversation. For each mistake or gap you can point to, write one short bullet in the first person. Say where I went wrong and what I can check next time. Combine observations that share a cause. If you find no clear issue, just tell me.',
    'Append the review bullets to {{path}} under `# Practice History` in the `## {{date}}` subsection. Create any missing headings at those levels. If the date already has entries, append only new observations. Preserve all existing content and note properties unless I ask you to change them.',
  ].join('\n\n'),
}
const practiceDefaults = {
  zh: [
    '请和我一起练习 {{title}}. 让我先独立思考. 只回答我问的内容, 不主动指出错误或遗漏. 我要求提示时, 一次只给一个小提示.',
    '当我说 "整理" 时, 把我本次尝试的思路和原始代码追加到 {{path}} 的 `# History` 下, 放在 `## {{date}}` 小节中. 用第一人称简记实际犯的错误和下次的检查方法. 缺少标题时创建, 保留已有内容和笔记属性.',
  ].join('\n\n'),
  en: [
    'Practice {{title}} with me. Let me think independently. Answer only what I ask. Hold back corrections and reminders unless requested. When I ask for a hint, give one small hint at a time.',
    'When I say "summarize" or "整理", append my approach and original code for this attempt to {{path}} under `# History` in `## {{date}}`. Briefly record any observed mistakes and what I can check next time in the first person. Create missing headings and preserve existing content and note properties.',
  ].join('\n\n'),
}
export const legacyFolder = 'Job-Search/Coding/Problems'
export const defaultSettings = {
  folder: 'Coding/Problems', fields: defaultFields, reviewLimit: 10, newLimit: 2,
  practiceScope: 'all' as Limits['practiceScope'], selectionMode: 'separate' as Limits['selectionMode'],
  newPolicy: 'subpattern' as Limits['newPolicy'], reviewPolicy: 'overdue' as Limits['reviewPolicy'],
  mixPolicy: 'reviews-first' as Limits['mixPolicy'], reviewsPerNew: 2,
  stableDays: 30, language: 'auto' as 'auto' | 'zh' | 'en',
  practiceOverride: '',
}
export type Settings = typeof defaultSettings
export function promptTemplate(settings: Settings, t: (en: string, zh: string) => string): string {
  return settings.practiceOverride || t(practiceDefaults.en, practiceDefaults.zh)
}

/** A daily-rule draft must never include unrelated plugin settings. */
export function queueRules({ practiceScope, selectionMode, reviewLimit, newLimit, newPolicy, reviewPolicy, mixPolicy, reviewsPerNew }: Limits): Limits {
  return { practiceScope, selectionMode, reviewLimit, newLimit, newPolicy, reviewPolicy, mixPolicy, reviewsPerNew }
}

export function sameRules(a: Limits, b: Limits) {
  return (Object.keys(queueRules(a)) as (keyof Limits)[]).every(key => a[key] === b[key])
}
/** Only supported options are written back to the vault. */
export function loadSettings(saved: Partial<Settings> & { rotate?: boolean; practice?: string } = {}): Settings {
  const config = { ...defaultSettings }
  for (const key of Object.keys(defaultSettings) as (keyof Settings)[]) {
    if (saved[key] !== undefined) Object.assign(config, { [key]: saved[key] })
  }
  if (!PRACTICE_SCOPES.includes(config.practiceScope)) config.practiceScope = 'all'
  if (config.selectionMode !== 'pattern') config.selectionMode = 'separate'
  if (saved.newPolicy === undefined || !NEW_POLICIES.includes(saved.newPolicy)) config.newPolicy = saved.rotate === false ? 'library' : 'subpattern'
  if (!REVIEW_POLICIES.includes(config.reviewPolicy)) config.reviewPolicy = defaultSettings.reviewPolicy
  if (!MIX_POLICIES.includes(config.mixPolicy)) config.mixPolicy = defaultSettings.mixPolicy
  if (!Number.isInteger(config.reviewsPerNew) || config.reviewsPerNew < 1 || config.reviewsPerNew > 10)
    config.reviewsPerNew = defaultSettings.reviewsPerNew
  // Explicitly saved templates keep their language, including when an old default is upgraded.
  if ([legacyPracticePrompt, previousPracticePrompt, previousDefaults.en].includes(saved.practiceOverride ?? '')) config.practiceOverride = practiceDefaults.en
  else if (saved.practiceOverride === previousDefaults.zh) config.practiceOverride = practiceDefaults.zh
  else if (saved.practiceOverride === undefined && typeof saved.practice === 'string'
    && ![legacyPracticePrompt, previousPracticePrompt, ...Object.values(previousDefaults)].includes(saved.practice))
    config.practiceOverride = saved.practice
  config.fields = Object.fromEntries(fieldNames.map(key => [key, saved.fields?.[key] ?? defaultFields[key]])) as Fields
  return config
}

export const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => Object.hasOwn(values, key) ? values[key] : match)

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function canonical(input: unknown, fields: Fields) {
  const properties = isRecord(input) ? input : {}
  return Object.fromEntries(fieldNames.map(key => [key, properties[fields[key]]]))
}

export function validFields(fields: Fields) {
  const values = fieldNames.map(key => fields[key])
  return values.every(name => typeof name === 'string' && !!name.trim() && !/[\r\n]/.test(name)
    && !['__proto__', 'prototype', 'constructor', 'position'].includes(name)) && new Set(values.map(value => value.toLowerCase())).size === values.length
}

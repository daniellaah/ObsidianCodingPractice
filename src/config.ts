import { LIST_KEYS } from './problem-lists'
import { SKILL_STRATEGIES, STUDY_MODES, type SkillStrategy, type StudyMode } from './interview'
import { MIX_POLICIES, type Limits } from './model'

export const fieldNames = ['problem_id', 'title', 'source', 'difficulty', 'patterns', 'subpatterns', 'companies', 'problem_sets',
  'practice_log', 'next_review', 'suspended'] as const
export type Field = typeof fieldNames[number]
export type Fields = Record<Field, string>
export const yamlKey = (name: string) => /^[a-z_][a-z_0-9]*$/i.test(name) && !/^(true|false|null)$/i.test(name) ? name : JSON.stringify(name)
export const defaultFields = Object.fromEntries(fieldNames.map(key => [key, key])) as Fields
const practiceDefaults = {
  en: 'Practice {{title}} with me.\nNote: {{path}}',
  zh: '请和我一起练习 {{title}}.\n笔记: {{path}}',
}
export const defaultSettings = {
  studyMode: 'maintenance' as StudyMode, targetCompany: '', passFrom: '', rotationFrom: '',
  hotFirst: true, hideHints: false,
  firstPassSkillStrategy: 'least-recent' as SkillStrategy, sprintSkillStrategy: 'heat' as SkillStrategy,
  folder: 'Coding/Problems', fields: defaultFields, reviewLimit: 10, newLimit: 2, patternLimit: 0,
  practiceScope: 'leetcode' as Limits['practiceScope'],
  mixPolicy: 'reviews-first' as Limits['mixPolicy'],
  language: 'auto' as 'auto' | 'zh' | 'en',
  practiceOverride: '',
}
export type Settings = typeof defaultSettings
export function promptTemplate(settings: Settings, t: (en: string, zh: string) => string): string {
  return settings.practiceOverride || t(practiceDefaults.en, practiceDefaults.zh)
}

/** A daily-rule draft must never include unrelated plugin settings. */
export function queueRules(settings: Limits): Limits {
  const { practiceScope, reviewLimit, newLimit, patternLimit, mixPolicy } = settings
  const { studyMode, targetCompany, passFrom, rotationFrom, hotFirst, firstPassSkillStrategy, sprintSkillStrategy, hideHints } = settings
  return { practiceScope, reviewLimit, newLimit, patternLimit, mixPolicy,
    studyMode, targetCompany, passFrom, rotationFrom, hotFirst, firstPassSkillStrategy, sprintSkillStrategy, hideHints }
}

export function sameRules(a: Limits, b: Limits) {
  return (Object.keys(queueRules(a)) as (keyof Limits)[]).every(key => a[key] === b[key])
}
/** Only supported options are written back to the vault. */
export function loadSettings(saved: Partial<Settings> = {}): Settings {
  const config = { ...defaultSettings }
  for (const key of Object.keys(defaultSettings) as (keyof Settings)[]) {
    if (saved[key] !== undefined) Object.assign(config, { [key]: saved[key] })
  }
  if (!STUDY_MODES.includes(config.studyMode)) config.studyMode = 'maintenance'
  for (const key of ['firstPassSkillStrategy', 'sprintSkillStrategy'] as const)
    if (!SKILL_STRATEGIES.includes(config[key])) config[key] = defaultSettings[key]
  for (const key of ['hotFirst', 'hideHints'] as const)
    if (typeof config[key] !== 'boolean') config[key] = defaultSettings[key]
  config.targetCompany = typeof config.targetCompany === 'string' ? config.targetCompany.trim().toLowerCase() : ''
  for (const key of ['passFrom', 'rotationFrom'] as const)
    if (typeof config[key] !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(config[key])) config[key] = ''
  for (const key of ['reviewLimit', 'newLimit'] as const) {
    if (!Number.isSafeInteger(config[key]) || config[key] < 0 || config[key] > 10000)
      config[key] = defaultSettings[key]
  }
  if (!LIST_KEYS.includes(config.practiceScope)) config.practiceScope = 'leetcode'
  if (!Number.isSafeInteger(config.patternLimit) || config.patternLimit < 0) config.patternLimit = 0
  if (!MIX_POLICIES.includes(config.mixPolicy)) config.mixPolicy = defaultSettings.mixPolicy
  if (typeof config.practiceOverride !== 'string') config.practiceOverride = ''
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
  const result = Object.fromEntries(fieldNames.map(key => [key, properties[fields[key]]]))
  if (!Object.values(fields).includes('cp_group_overrides')) result.cp_group_overrides = properties.cp_group_overrides
  return result
}

export function validFields(fields: Fields) {
  const values = fieldNames.map(key => fields[key])
  return values.every(name => typeof name === 'string' && !!name.trim() && !/[\r\n]/.test(name)
    && !['__proto__', 'prototype', 'constructor', 'position'].includes(name)) && new Set(values.map(value => value.toLowerCase())).size === values.length
}

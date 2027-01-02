import type { StudyMode } from './interview'
import { daysBetween, type Cause, type Outcome, type Difficulty, type Rating, type Status } from './model'
export type Translate = (en: string, zh: string) => string
export const showReviewInterval = (mode: StudyMode) => mode !== 'first-pass'
export const studyModeLabels = (t: Translate) => ({
  'first-pass': t('First pass', '首轮覆盖'), consolidate: t('Consolidation', '薄弱巩固'),
  maintenance: t('Maintenance', '长期保持'), sprint: t('Interview sprint', '面试冲刺'),
})
export const skillStrategyLabels = (t: Translate) => ({
  heat: t('A · Highest frequency first', 'A · 热度优先'),
  'least-recent': t('B · Least recently practiced first', 'B · 最久未练优先'),
  'heat-band': t('C · Rotate within frequency bands', 'C · 热度分档后轮换'),
})

export const outcomeLabel = (outcome: Outcome, t: Translate) => ({
  independent: t('Independent','独立完成'), assisted: t('With hints','提示后完成'), unfinished: t('Unfinished','未完成'),
})[outcome]

export const causeLabel = (cause: Cause, t: Translate) => ({
  idea: t('No approach','没有思路'), algorithm: t('Wrong algorithm','选错算法'), edge: t('Edge cases','边界条件'),
  implementation: t('Implementation','代码实现'), complexity: t('Complexity','复杂度'), timeout: t('Ran out of time','时间超限'),
})[cause]

export const ratingLabel = (rating: Rating, t: Translate) => ({
  again: t('Again', '重来'), hard: t('Hard', '吃力'), good: t('Good', '良好'), easy: t('Easy', '轻松'),
})[rating]
export const ratingDescription = (rating: Rating, t: Translate) => ({
  again: t('I needed a key hint or could not finish.', '需要关键提示，或没做出来。'),
  hard: t('I solved it independently, but got stuck along the way.', '独立做出，中途有明显卡顿。'),
  good: t('I solved it independently and can explain my approach.', '独立做出，也能解释思路。'),
  easy: t('I could implement and explain the solution fluently.', '独立写出解法，整个过程和讲解都很顺畅。'),
})[rating]
export const statusLabel = (status: Status, t: Translate) => ({
  new: t('New', '新题'), unscheduled: t('Awaiting first schedule', '待首次排期'), learning: t('Learning', '学习中'), reviewing: t('Reviewing', '复习中'), stable: t('Stable', '稳固'),
})[status]

export const difficultyLabel = (difficulty: Difficulty, t: Translate) => ({
  Easy: t('Easy', '简单'), Medium: t('Medium', '中等'), Hard: t('Hard', '困难'), Unknown: t('Unknown', '未知'),
})[difficulty]

/** A date as its distance from today: yesterday, in 3d, 12d ago. */
export function relativeDay(date: string, today: string, t: Translate) {
  const n = daysBetween(today, date)
  if (Math.abs(n) <= 1) return [t('yesterday', '昨天'), t('today', '今天'), t('tomorrow', '明天')][n + 1]
  return n > 0 ? t(`in ${n}d`, `${n} 天后`) : t(`${-n}d ago`, `${-n} 天前`)
}

export type QueueStatus = 'queued' | 'done' | 'skipped' | 'suspended'
export function queueStatusLabel(status: QueueStatus, t: Translate) {
  return { queued: t('In queue','已在队列'), done: t('Done today','今天已完成'),
    skipped: t('Skipped today','今天已跳过'), suspended: t('Suspended','已暂停') }[status]
}

export class AddProblemError extends Error {
  constructor(readonly kind: 'unknown-slug' | 'name-conflict', readonly value: string) { super(kind) }
}

export function errorText(error: unknown, t: Translate) {
  if (error instanceof AddProblemError) {
    return error.kind === 'unknown-slug'
      ? t('No LeetCode problem found for ' + error.value + '. Check the link.', '未找到 LeetCode 题目 ' + error.value + '，请检查链接。')
      : t('Check the existing note ' + error.value + ' or choose another title.', '请检查同名笔记 ' + error.value + '，或使用其他题名。')
  }
  const message = error instanceof Error ? error.message : String(error)
  const translations: Record<string, string> = {
    'Unsupported practice log format': '练习记录格式无法安全更新。请在笔记中检查记录属性，保留原有条目并使用文本或列表格式。',
    'Multiple notes claim this problem': '多篇笔记指向同一道题，请检查副本或重合题号。',
    'Source and problem ID disagree': '原题链接与笔记题号不一致。',
    'no valid problem_id': '缺少有效题号。',
    'no title': '缺少题名。',
    'Invalid problem properties': '无法读取这篇笔记的题目属性。',
    'Problem identity changed': '题目编号已变更，请重新选择题目。',
    'This rating changed or cannot be identified. Check the practice log.': '这条评级已变更或无法唯一识别，请检查笔记的练习记录。',
    'Enter a LeetCode problem link': '请输入 LeetCode 题目链接。',
    'Use a public problem link': '请输入公开的题目链接。',
    'Use a LeetCode problem link': '请输入 LeetCode 题目链接。',
    'LeetCode could not be reached for the problem number. Try again in a moment.': '暂时无法从 LeetCode 获取题号，请稍后重试。',
  }
  return t(message, translations[message] ?? message)
}

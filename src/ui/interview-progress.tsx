import type CodingPlugin from '../main'
import { heat, inCurrentPass, studyGrouping } from '../interview'
import { review, type Problem } from '../model'
import { inList, LISTS, scopeLabel } from '../problem-lists'
import { skillStrategyLabels, studyModeLabels } from '../strings'
import { Progress } from './controls'

export function InterviewProgress({ plugin }: { plugin: CodingPlugin }) {
  const { t, config } = plugin
  const { pattern, skill } = studyGrouping(config.practiceScope)
  const eligible = plugin.problems().filter(p => p.track === 'algorithm' && !p.suspended)
  const pool = eligible.filter(p => inList(p, config.practiceScope))
  if (!pool.length) return null
  const pass = config.studyMode === 'first-pass'
  const strategy = pass ? config.firstPassSkillStrategy : config.studyMode === 'sprint' ? config.sprintSkillStrategy : null
  const rated = (p: Problem) => p.attempts.some(a => a.scheduled)
  const covered = pool.filter(p => pass ? inCurrentPass(p, config) : rated(p)).length
  const days = config.newLimit ? Math.ceil((pool.length - covered) / config.newLimit) : null
  const trained = pool.filter(rated)
  const weak = trained.filter(p => ['again', 'hard'].includes(review(p.attempts).lastRating ?? ''))
  const counts = (items: Problem[]) => items.filter(rated).length + ' / ' + items.length
  const grouped = (key: (p: Problem) => string) => {
    const total = new Set(pool.map(key).filter(Boolean))
    const solved = new Set(trained.filter(p => ['good', 'easy'].includes(review(p.attempts).lastRating ?? '')).map(key).filter(Boolean))
    return solved.size + ' / ' + total.size
  }
  return <section className="cp-calendar-card">
    <h3>{t('Interview preparation', '面试备战')} · {scopeLabel(config.practiceScope, t)}</h3>
    <p className="cp-muted">{studyModeLabels(t)[config.studyMode]}
      {strategy && ' · Sub-pattern · ' + (config.hotFirst ? skillStrategyLabels(t)[strategy]
        : t('Least recently practiced first (frequency off)', '最久未练优先（已关闭热门优先）'))}</p>
    <p>{pass ? t('Current pass (excluding suspended)', '本轮覆盖（不含暂停题）') : t('Rated (excluding suspended)', '已评级（不含暂停题）')} · {covered} / {pool.length}
      {pass && days !== null && t(' · ' + days + ' practice days left', ' · 预计还需 ' + days + ' 个练习日')}</p>
    {pass && covered === pool.length && <p>{t('Pass complete. Choose consolidation or expand your scope in settings.',
      '本轮已完成。可在设置中切换到薄弱巩固，或扩大练习范围。')}</p>}
    <Progress value={100 * covered / pool.length} aria-label={t('Coverage', '覆盖率')}/>
    <p>{t('All-time ratings (excluding suspended)', '历史评级覆盖（不含暂停题）')} · {LISTS.hot} {counts(eligible.filter(p => heat(p) >= 5))}
      {' · '}{LISTS.core} {counts(eligible.filter(p => inList(p, 'core')))}</p>
    <p>{t('At least one Good or Easy in scope', '当前范围内至少一题最近评为良好或轻松')}
      {' · Pattern '}{grouped(pattern)}{' · Sub-pattern '}{grouped(p => skill(p) && pattern(p) + '/' + skill(p))}</p>
    <details><summary>{t('Again or Hard', '重来或吃力')} · {weak.length}</summary>
      {weak.sort((a,b) => heat(b) - heat(a)).map(p => <div key={p.id}>
        <button className="cp-button" onClick={() => plugin.run(() => plugin.openNote(p))}>{p.number} {p.title}</button>
      </div>)}</details>
  </section>
}

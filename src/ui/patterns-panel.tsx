import { useMemo, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import type CodingPlugin from '../main'
import { displayTitle, lastPracticed, type Problem } from '../model'
import { groupProblems, searchGroups, type Grouping } from '../patterns/groups'
import { openManager } from './pattern-manager'
import { generateDialog } from './pattern-dialog'
import { pagePath } from '../patterns/pages'
import { Button, Input, Progress } from './controls'
import { mastery, masterySummary } from '../mastery'
import { Variants } from './variants'
import { PatternPractice } from './pattern-practice'
import { MasteryIcon, masteryLabels } from './mastery'
import type { Translate } from '../strings'

function groupSummary(problems: Problem[]) {
  const last = problems.reduce((day, p) => lastPracticed(p) > day ? lastPracticed(p) : day, '')
  return { ...masterySummary(problems), last }
}

function GroupStats({ summary, t, compact = false, dated }: {
  summary: ReturnType<typeof groupSummary>; t: Translate; compact?: boolean; dated: boolean
}) {
  const { practiced, total, counts, percent } = summary
  const rate = percent === null ? t('Too few samples', '样本不足') : t('Mastery ', '掌握率 ') + percent + '%'
  const stats = <>
    <span>{t('Practiced', '已练')} {practiced}/{total}</span>
    {!compact && <Progress aria-label={t('Practice coverage','练习覆盖率')} value={total ? 100 * practiced / total : 0}/>}
    <span className="cp-weak-count" data-weak={counts.weak > 0}>{t('Weak', '薄弱')} {counts.weak}</span>
    {dated ? <span>{t('Last practiced','上次练习')} · {summary.last || t('Never','未练')}</span>
      : <span>{t('Mastered', '已掌握')} {counts.mastered}</span>}
    {(!compact || percent !== null) && <span>{rate}</span>}
  </>
  if (compact) return <small className="cp-section-stats">{stats}</small>
  return <div className="cp-pattern-stats" role="status">
    {stats}
  </div>
}

export function PatternsPanel({ plugin, active }: { plugin: CodingPlugin; active: boolean }) {
  const { t } = plugin
  const labels = masteryLabels(t)
  const [order, setOrder] = useState('name')
  const dated = order === 'recent' || order === 'oldest'
  const [mode, setMode] = useState<Grouping>(plugin.patternLocation?.mode ?? 'interview')
  const [, redraw] = useState(0)
  const [query, setQuery] = useState('')
  const [selected, select] = useState('')
  const [expanded, expand] = useState<Record<string, boolean>>({})
  const problems = active ? plugin.problems() : undefined
  const groups = useMemo(() => problems ? groupProblems(problems, mode, plugin.patternDefinitions) : [], [problems, mode, plugin.patternDefinitions])
  const ranked = useMemo(() => {
    const summaries = new Map(groups.flatMap(g => [g, ...g.sections]).map(g => [g.problems, groupSummary(g.problems)]))
    function compare(a: { problems: Problem[] }, b: { problems: Problem[] }) {
      const left = summaries.get(a.problems)!, right = summaries.get(b.problems)!
      if (order === 'recent') return right.last.localeCompare(left.last)
      if (order === 'oldest') return left.last.localeCompare(right.last)
      if (order === 'weak') return right.counts.weak - left.counts.weak
      return (left.percent ?? 101) - (right.percent ?? 101)
    }
    const sorted = order === 'name' ? groups : [...groups].sort(compare).map(g => ({ ...g, sections: [...g.sections].sort(compare) }))
    return { sorted, summaries }
  }, [groups, order])
  const visible = useMemo(() => searchGroups(ranked.sorted, query), [ranked, query])
  const current = visible.find(g => g.name === selected) ?? visible[0]
  if (!active) return null
  let path = ''
  try {
    if (current && plugin.patternLocation) path = pagePath(plugin.patternLocation.dir, current.name)
  } catch { /* Invalid names are reported during preview. */ }
  function link(p: Problem) {
    return <a className="cp-pattern-link internal-link" key={p.id} href={p.path} onClick={event => {
      event.preventDefault()
      plugin.run(() => plugin.openNote(p, event.ctrlKey || event.metaKey))
    }}>
      <MasteryIcon level={mastery(p)} labels={labels}/>
      {displayTitle(p)}
    </a>
  }
  return <section className="cp-patterns" aria-label="Patterns">
    <header><h2>Patterns</h2>
      <div className="cp-search"><Search size={15} aria-hidden="true"/>
        <Input type="search" aria-label={t('Search patterns or problems','搜索题型或题目')} placeholder={t('Search patterns or problems','搜索题型或题目')}
          value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQuery('') }}/>
      </div>
      <select aria-label={t('Group by','分组方式')} value={mode} onChange={e => setMode(e.target.value as Grouping)}>
        <option value="interview">{t('Interview groups','面试分组')}</option><option value="notes">{t('Note classifications','笔记分类')}</option>
      </select>
      <select aria-label={t('Sort groups','分类排序')} value={order} onChange={e => setOrder(e.target.value)}>
        <option value="name">{t('By name','按名称')}</option>
        <option value="weak">{t('Most weak problems','薄弱题最多')}</option>
        <option value="mastered">{t('Lowest mastery','掌握率最低')}</option>
        <option value="recent">{t('Recently practiced','最近练习优先')}</option>
        <option value="oldest">{t('Least recently practiced','最久未练优先')}</option>
      </select>
      <Button onClick={() => generateDialog(plugin, mode, () => redraw(n => n + 1))}>{t('Generate notes','生成笔记')}</Button>
      <Button onClick={() => openManager(plugin, current?.name, name => { select(name); setQuery('') })}>{t('Manage','管理')}</Button>
    </header>
    {!current ? <div role="status" className="cp-empty">{!groups.length ? t('Import problems from the LeetCode tab to start exploring patterns.','先从 LeetCode 页导入题目。')
      : <>{t('No matches.', '没有匹配结果。')} <Button onClick={() => setQuery('')}>{t('Clear search','清除搜索')}</Button></>}</div> :
      <div className="cp-pattern-layout">
        <nav aria-label={t('Choose a pattern','选择题型')}>
          {visible.map(g => {
            const { practiced, total, counts, last } = ranked.summaries.get(g.problems)!
            return <Button key={g.name} variant="ghost" aria-pressed={current.name === g.name} onClick={() => select(g.name)}>
              {g.name}{dated ? <small>{last || t('Never','未练')}</small> : <small>{counts.weak > 0 && <span className="cp-weak-count" data-weak="true">{t('Weak','薄弱')} {counts.weak}</span>} {practiced}/{total}</small>}
            </Button>
          })}
        </nav>
        <select aria-label="Pattern" value={current.name} onChange={e => select(e.target.value)}>
          {visible.map(g => <option key={g.name}>{g.name}</option>)}
        </select>
        <article key={current.name}>
          <div className="cp-pattern-heading"><h3>{current.name}</h3>
            {path && plugin.app.vault.getFileByPath(path) && <Button onClick={() => plugin.run(() => plugin.openNote({ path }))}>{t('Open note','打开笔记')}</Button>}
          </div>
          <GroupStats summary={ranked.summaries.get(current.problems)!} t={t} dated={dated}/>
          {!!current.sections.length && <PatternPractice key={JSON.stringify([mode, current.name, query, plugin.day()])}
            plugin={plugin} pattern={current}/>}
          <Variants key={JSON.stringify([mode, current.name, query])} plugin={plugin}
            visible={new Set(current.sections.flatMap(s => (s.matches ?? s.problems).map(p => p.id)))}/>
          {!current.sections.length && <p className="cp-muted">{t('Choose Manage to create your first sub-pattern.','点击管理创建第一个子分类。')}</p>}
          {current.sections.map((s, i) => {
            const id = JSON.stringify([mode, current.name, s.name, query])
            const open = expanded[id] ?? (!!query.trim() || i === 0)
            return <div key={s.name} className="cp-pattern-section">
              <Button variant="ghost" aria-expanded={open} onClick={() => expand(prev => ({ ...prev, [id]: !open }))}>
                <ChevronRight size={15} aria-hidden="true"/>{s.name}
                <GroupStats summary={ranked.summaries.get(s.problems)!} t={t} dated={dated} compact/>
              </Button>
              {open && (s.matches ?? s.problems).map(link)}
              {open && !s.problems.length && <p className="cp-muted">{t('No problems assigned yet.','尚未分配题目。')}</p>}
            </div>
          })}
        </article>
      </div>}
  </section>
}

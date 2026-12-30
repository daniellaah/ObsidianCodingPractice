import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Select } from '@base-ui/react/select'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Plus, Search } from 'lucide-react'
import { companiesFor, heat, interviewEntry, studyPattern, studySkill } from '../interview'
import { InterviewProgress } from './interview-progress'
import { catalogs } from '../import-library'
import { DSA_LIST_KEYS, ML_SCOPES, scopeLabel } from '../problem-lists'
import { Menu, Notice } from 'obsidian'
import type CodingPlugin from '../main'
import { addDays, awaitsFirstSchedule, calendarWeeks, DIFFICULTIES, displayTitle, lastPracticed, review, type Problem, type Track } from '../model'
import { LISTS, inList, interviewRow, libraryRows, noLibraryFilters, type LibraryFilters, type LibrarySort, type List } from '../library'
import { difficultyLabel, errorText, queueStatusLabel, ratingLabel } from '../strings'
import { AddProblemModal } from '../add'
import { Badge, Button, Input, Progress, Tabs, TabsContent, TabsList, TabsTrigger } from './controls'

import { SubpatternPills } from './subpattern-pills'
import { ShadowReport } from './shadow-report'

export type PracticeTab = 'practice' | 'dsa' | 'ml' | 'activity'
export function PracticeTabs({ plugin, desk, tab, change }: {
  plugin: CodingPlugin; desk: HTMLElement; tab: PracticeTab; change: (tab: PracticeTab) => void
}) {
  const [activityDate, setActivityDate] = useState('')
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { host.current?.appendChild(desk); return () => desk.remove() }, [desk])
  const { t } = plugin
  return <Tabs className="cp-shell" value={tab} onValueChange={v => change(v as PracticeTab)}>
    <div className="cp-navigation"><TabsList aria-label={t('Practice navigation', '练习导航')}>
      <TabsTrigger value="practice">{t('Practice', '练习')}</TabsTrigger>
      <TabsTrigger value="dsa">DSA</TabsTrigger>
      <TabsTrigger value="ml">ML</TabsTrigger>
      <TabsTrigger value="activity">{t('Activity', '活动')}</TabsTrigger>
    </TabsList></div>
    {!plugin.ready && <p className="cp-empty" role="status">{t('Reading problem notes…','正在读取题目笔记…')}</p>}
    <TabsContent keepMounted value="practice" className="cp-tab-panel"><div className="cp-practice-host" hidden={!plugin.ready} ref={host}/></TabsContent>
    <LibraryPanel plugin={plugin} track="algorithm" value="dsa" active={tab === 'dsa'}/>
    <LibraryPanel plugin={plugin} track="ml" value="ml" active={tab === 'ml'}/>
    <TabsContent keepMounted value="activity" className="cp-tab-panel">{plugin.ready && (tab === 'activity') && <ActivityPage plugin={plugin} picked={activityDate} pick={setActivityDate}/>}</TabsContent>
  </Tabs>
}

function NoteLink({ plugin, problem }: { plugin: CodingPlugin; problem: Problem }) {
  return <a className="cp-note-link internal-link" href={problem.path} onClick={e => {
    e.preventDefault(); plugin.run(() => plugin.openNote(problem, e.metaKey || e.ctrlKey))
  }}>{displayTitle(problem)}</a>
}

function DifficultyBadge({ difficulty }: { difficulty: Problem['difficulty'] }) {
  return <Badge className={'cp-difficulty cp-difficulty-' + difficulty.toLowerCase()}>{difficulty}</Badge>
}

function SubpatternFilter({ label, pattern, value, names, change }: {
  label: string; pattern: string; value: string; names: string[]; change: (name: string) => void
}) {
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null)
  return <Select.Root value={value} disabled={!pattern} onValueChange={name => change(name ?? '')} modal={false}>
    <Select.Trigger ref={setTrigger} className="cp-subpattern-select" aria-label={value ? label + ' · ' + value : label}>
      {value ? <SubpatternPills goals={[{ pattern, name: value }]}/> : label}<ChevronDown size={14} aria-hidden="true"/>
    </Select.Trigger>
    <Select.Portal container={trigger?.ownerDocument.body}>
      <Select.Positioner className="cp-menu-positioner" align="start" alignItemWithTrigger={false}>
        <Select.Popup className="cp-ui cp-menu"><Select.List aria-label={label}>
          {['', ...names].map(name => <Select.Item key={name} value={name} label={name || label} aria-label={name || label} className="cp-menu-item">
            <Select.ItemText>{name ? <SubpatternPills goals={[{ pattern, name }]}/> : label}</Select.ItemText>
          </Select.Item>)}
        </Select.List></Select.Popup>
      </Select.Positioner>
    </Select.Portal>
  </Select.Root>
}

const trackLists: Record<Track, List[]> = {
  algorithm: ['algorithm', ...DSA_LIST_KEYS],
  ml: ['ml', ...ML_SCOPES.slice(1)],
}

function LibraryPanel({ plugin, track, value, active }: {
  plugin: CodingPlugin; track: Track; value: PracticeTab; active: boolean
}) {
  const [list, selectList] = useState<List>()
  const [visited, setVisited] = useState(false)
  useEffect(() => { if (active) setVisited(true) }, [active])
  return <TabsContent keepMounted value={value} className="cp-tab-panel cp-library-panel">
    {plugin.ready && (active || visited) && <Library plugin={plugin} track={track} list={list} selectList={selectList}/>}
  </TabsContent>
}

const libraryPageSize = 50
const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b))

function Library({ plugin, track, list: selected, selectList }: {
  plugin: CodingPlugin; track: Track; list?: List; selectList: (list: List) => void
}) {
  const { t } = plugin
  const [filters, setFilters] = useState(noLibraryFilters)
  const [set, chooseSet] = useState('')
  const [scope, chooseScope] = useState('')
  const [limit, setLimit] = useState(libraryPageSize)
  const [facetsOpen, setFacetsOpen] = useState(false)
  const [sort, setSort] = useState<LibrarySort>()
  const problems = plugin.problems()
  const lists = trackLists[track]
  const visibleLists = track === 'algorithm' ? DSA_LIST_KEYS : lists
  const pools = useMemo(() => Object.fromEntries(lists.map(key => {
    const rows = problems.filter(p => inList(p, key))
    return [key, ['core', 'hot', 'hot100', 'top150', 'lc75'].includes(key) ? rows.map(interviewRow) : rows]
  })), [lists, problems])
  const list = selected ?? (track === 'algorithm' && pools.leetcode.length ? 'leetcode' : track)
  const showAllDsa = track === 'algorithm' && pools.algorithm.length > pools.leetcode.length
  const columns = [
    ['problem', t('Problem', '题目')], ['pattern', 'Pattern'], ['subpattern', 'Sub-pattern'],
    ['difficulty', t('Difficulty', '难度')], ['lastPracticed', t('Last practiced', '上次练习')],
  ] as const
  const results = useRef<HTMLDivElement>(null)
  const lastRow = useRef<HTMLTableRowElement>(null)
  useLayoutEffect(() => {
    const table = results.current
    const panel = table?.closest('.cp-library-panel')
    if (!table || !panel) return
    // A sticky column heading can be activated from deep in the results.
    const offset = table.getBoundingClientRect().top - panel.getBoundingClientRect().top
    if (offset < 0) panel.scrollTop += offset
  }, [list, set, filters, scope, sort])
  const { day, unavailable } = plugin.today()
  const heading = track === 'ml' ? t('ML library', 'ML 题库') : t('DSA library', 'DSA 题库')
  const label = (key: List) => key === 'algorithm' ? scopeLabel('all', t) : key === 'ml' ? t('All', '全部') : LISTS[key]
  const ids = useMemo(() => new Set(problems.map(p => p.id)), [problems])
  const missing = catalogs[track].some(p => !ids.has(p.id))
  const pool = pools[list]
  const sets = useMemo(() => unique(pool.flatMap(p => p.problemSets)), [pool])
  const members = useMemo(() => set ? pool.filter(p => p.problemSets.includes(set)) : pool, [set, pool])
  const practiced = members.filter(p => p.attempts.length > 0).length
  const coverage = members.length ? 100 * practiced / members.length : 0
  const patterns = useMemo(() => unique(members.flatMap(p => p.patterns)), [members])
  const companies = useMemo(() => unique(members.flatMap(companiesFor)), [members])
  const subpatterns = useMemo(() => unique(members.flatMap(p => p.goals.filter(g => g.pattern === filters.pattern).map(g => g.name))), [members, filters.pattern])
  const matches = useMemo(() => libraryRows(members, 'all', filters, sort).filter(p => {
    if (scope === 'unscheduled') return !p.suspended && awaitsFirstSchedule(p)
    if (scope === 'new') return !p.attempts.length
    if (scope === 'weak') return !p.suspended && ['again','hard'].includes(review(p.attempts).lastRating ?? '') && !awaitsFirstSchedule(p)
    if (scope === 'suspended') return p.suspended
    if (scope !== 'due') return true
    const due = review(p.attempts).nextReview
    return !p.suspended && !!due && due <= day
  }), [members, filters, scope, day, sort])
  useLayoutEffect(() => {
    const root = results.current?.closest('.cp-library-panel')
    const row = lastRow.current
    if (!root || !row || limit >= matches.length) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setLimit(Math.min(limit + libraryPageSize, matches.length))
    }, { root, rootMargin: '0px 0px 240px 0px' })
    observer.observe(row)
    return () => observer.disconnect()
  }, [limit, matches])
  const filtered = !!(Object.values(filters).some(Boolean) || scope || set)
  function change(key: keyof LibraryFilters, value: string) {
    setFilters(previous => ({ ...previous, [key]: value, ...(key === 'pattern' ? { subpattern: '' } : {}) }))
    setLimit(libraryPageSize)
  }
  const facetLabels: Record<keyof LibraryFilters,string> = {search:t('Search','搜索'),difficulty:t('Difficulty','难度'),
    company:t('Company','公司'),pattern:'Pattern',subpattern:'Sub-pattern'}
  function dropdown(key: keyof LibraryFilters, label: string, values: readonly string[], disabled = false) {
    return <select aria-label={label} disabled={disabled} value={filters[key]} onChange={e => change(key, e.target.value)}>
      <option value="">{label}</option>{values.map(value => <option key={value} value={value}>{key === 'difficulty' ? difficultyLabel(value as Problem['difficulty'],t) : value}</option>)}
    </select>
  }
  function showQueueMenu(problem: Problem, row: HTMLTableRowElement, x: number, y: number) {
    const status = plugin.queueStatus(problem)
    const menu = new Menu()
    menu.addItem(item => item.setTitle(status ? queueStatusLabel(status,t) : t('Add to practice queue','加入练习队列'))
      .setIcon('list-plus').setDisabled(!!status).onClick(() => plugin.run(() => addRow(problem))))
    if (problem.suspended) menu.addItem(item => item.setTitle(t('Resume reviews','恢复复习')).setIcon('play')
      .onClick(() => plugin.run(() => plugin.suspend(problem))))
    menu.showAtPosition({ x, y }, row.ownerDocument)
  }
  async function addRow(problem: Problem) {
    if (await plugin.addToQueue(problem.id)) new Notice(t('Added to practice queue · ', '已加入练习队列 · ') + displayTitle(problem))
  }
  function rowAction(problem: Problem) {
    const status = unavailable.get(problem.id)
    if (problem.suspended) return <Button title={t('Reviews suspended','已暂停复习')} onClick={() => plugin.run(() => plugin.suspend(problem))}>{t('Resume','恢复复习')}</Button>
    return status ? <span>{queueStatusLabel(status,t)}</span>
      : <Button aria-label={t('Add to queue · ','加入队列 · ') + displayTitle(problem)} onClick={() => plugin.run(() => addRow(problem))}>{t('Add','加入')}</Button>
  }
  function resetFilters() {
    setFilters(noLibraryFilters()); chooseSet(''); chooseScope(''); setLimit(libraryPageSize)
  }
  function switchPool(key: List, subset = '') {
    const next = subset ? pools[key].filter(p => p.problemSets.includes(subset)) : pools[key]
    setFilters(previous => {
      const pattern = next.some(p => p.patterns.includes(previous.pattern)) ? previous.pattern : ''
      const subpattern = pattern && next.some(p => p.goals.some(g => g.pattern === pattern && g.name === previous.subpattern)) ? previous.subpattern : ''
      const company = next.some(p => companiesFor(p).includes(previous.company)) ? previous.company : ''
      return { ...previous, pattern, subpattern, company }
    })
    selectList(key); chooseSet(subset); setLimit(libraryPageSize)
  }
  return <section className="cp-page cp-library" aria-label={heading}>
    {plugin.identities.conflicts().size > 0 && <section className="cp-identity-issues">
      <h3>{t('Notes needing attention', '需检查的题目笔记')}</h3>
      <p>{t('Open a note to check its ID and source, or confirm the ID matched by its problem link.', '可打开笔记检查题号和来源，或确认使用原题链接匹配的题号。')}</p>
      <ul>{Array.from(plugin.identities.conflicts().values(), issue => <li key={issue.path}>
        <a className="internal-link" href={issue.path} onClick={e => { e.preventDefault(); plugin.run(() => plugin.openNote(issue)) }}>{issue.path}</a>
        {' · '}{errorText(issue.reason, t)}
        {issue.repair && <Button onClick={() => plugin.run(() => plugin.repairIdentity(issue))}>
          {t('Confirm ID ', '确认修复为 ') + issue.expected}</Button>}
      </li>)}</ul>
    </section>}
    <header>
      <div className="cp-page-heading"><h2>{heading}</h2>
        <div className="cp-library-toolbar">
          {showAllDsa && <Button variant="ghost" aria-pressed={list === 'algorithm'} onClick={() => switchPool('algorithm')}>
            {label('algorithm')} · {pools.algorithm.length}
          </Button>}
          <Button variant="default" onClick={() => new AddProblemModal(plugin).open()}><Plus/>{t('Add problem', '新增题目')}</Button>
        </div>
      </div>
      <section className="cp-library-summary">
        <div className="cp-library-toolbar">
          <div className="cp-list-switch" role="group" aria-label={t('Study list', '题单范围')}>
            {visibleLists.map(key =>
              <Button key={key} variant="ghost" aria-pressed={list === key} onClick={() => switchPool(key)}>
                {label(key)}{key === track && <span className="cp-count">{pools[key].length}</span>}
              </Button>)}
          </div>
          <select className="cp-compact-pool" aria-label={t('Study list', '题单范围')} value={list} onChange={e => switchPool(e.target.value as List)}>
            {list === 'algorithm' && <option disabled value="algorithm">{label('algorithm')}</option>}
            {visibleLists.map(key => <option key={key} value={key}>{label(key)} · {pools[key].length}</option>)}
          </select>
          {track === 'algorithm' && <Button variant="ghost" aria-pressed={sort?.column === 'heat'}
            onClick={() => setSort(sort?.column === 'heat' ? undefined : { column: 'heat', direction: 'descending' })}>
            <ArrowDown size={14}/>{t('Most companies first', '按公司数降序')}</Button>}
          {missing && <Button onClick={() => plugin.run(() => plugin.importBuiltIn(track))}>
            <Plus/>{track === 'ml' ? t('Import 75 ML problems', '导入 75 道 ML 题') : t('Import 600 algorithms', '导入 600 道算法题')}
          </Button>}
        </div>
        <div className="cp-library-progress">
          <div><strong>{t('Coverage for ','题单覆盖率 · ') + (set || (list === 'algorithm' ? label(list) : LISTS[list]))}</strong>
            <span className="cp-library-percent">{Number(coverage.toFixed(1))}%</span></div>
          <Progress value={coverage} aria-label={t('Library coverage', '题库练习覆盖率')} aria-valuetext={practiced + ' / ' + members.length}/>
          <small>{t('Practiced', '已练')} {practiced} · {t('Not practiced', '未练')} {members.length - practiced}</small>
        </div>
      </section>
      <div className="cp-filters">
        <div className="cp-library-search"><div className="cp-search"><Search size={16}/><Input type="search" aria-label={t('Search problems', '搜索题库')}
          placeholder={t('Number, title, pattern or company', '搜索题号、标题、Pattern 或公司')} value={filters.search} onChange={e => change('search',e.target.value)}/></div>
          {filtered && <Button variant="ghost" onClick={resetFilters}>{t('Reset filters', '清除筛选')}</Button>}</div>
        <Button className="cp-facet-toggle" aria-expanded={facetsOpen} onClick={() => setFacetsOpen(!facetsOpen)}>
          {t('Filters', '筛选')} ({Object.values({...filters,search:'',scope,set}).filter(Boolean).length})
        </Button>
        <div className="cp-library-facets" data-open={facetsOpen}>
          <select className="cp-compact-sort" aria-label={t('Sort results','结果排序')} value={sort ? sort.column + ':' + sort.direction : ''}
            onChange={e => {
              const [column,direction] = e.target.value.split(':')
              setSort(column ? {column: column as LibrarySort['column'], direction: direction as LibrarySort['direction']} : undefined)
            }}>
            <option value="">{t('Default order','默认顺序')}</option>
            {columns.flatMap(([column,label]) => (['ascending','descending'] as const).map(direction =>
              <option key={column + direction} value={column + ':' + direction}>{label} · {direction === 'ascending' ? t('Ascending','升序') : t('Descending','降序')}</option>))}
          </select>
          {dropdown('pattern', t('All patterns','全部 Pattern'), patterns)}
          <SubpatternFilter label={t('All sub-patterns','全部 Sub-pattern')} value={filters.subpattern}
            names={subpatterns} pattern={filters.pattern} change={value => change('subpattern', value)}/>
          {dropdown('company', t('All companies','全部公司'), companies)}
          {dropdown('difficulty', t('All difficulties','全部难度'), DIFFICULTIES)}
          <select aria-label={t('Review status', '复习状态')} value={scope} onChange={e => { chooseScope(e.target.value); setLimit(libraryPageSize) }}>
            <option value="">{t('All review statuses', '全部复习状态')}</option><option value="unscheduled">{t('Awaiting first schedule','待首次排期')}</option><option value="due">{t('Due', '到期')}</option><option value="new">{t('Unpracticed', '未练过')}</option><option value="weak">{t('Again or Hard','重来或吃力')}</option><option value="suspended">{t('Suspended', '已暂停')}</option></select>
          {sets.some(s => !['Blind75','NeetCode150','NeetCode250','Hot100','TopInterview150','LeetCode75','MLCore30','MLCoding60','LLMCoding20'].includes(s)) && <select aria-label={t('Problem set','题单')} value={set} onChange={e => switchPool(list, e.target.value)}>
            <option value="">{t('All sets','全部题单')}</option>{sets.map(s => <option key={s}>{s}</option>)}</select>}
        </div>
      </div>
      {filtered && <div className="cp-filter-chips" aria-label={t('Active filters','已用筛选')}>
        {Object.entries(filters).filter(([,v]) => v).map(([key,value]) => {
          const label = facetLabels[key as keyof LibraryFilters] + ' · ' + (key === 'difficulty' ? difficultyLabel(value as Problem['difficulty'],t) : value)
          return <Button key={key} className={key === 'subpattern' ? 'cp-subpattern-filter' : undefined} aria-label={t('Remove ','移除 ') + label} onClick={() => change(key as keyof LibraryFilters,'')}>
            {key === 'subpattern' ? <>{facetLabels.subpattern} · <SubpatternPills goals={[{ pattern: filters.pattern, name: value }]}/></> : label} ×
          </Button>
        })}
        {scope && <Button onClick={() => chooseScope('')}>{{weak:t('Again or Hard','重来或吃力'),unscheduled:t('Awaiting first schedule','待首次排期'),due:t('Due','到期'),new:t('Unpracticed','未练过'),suspended:t('Suspended','已暂停')}[scope]} ×</Button>}
        {set && <Button onClick={() => switchPool(list)}>{set} ×</Button>}
      </div>}
      <p className="cp-muted" role="status">{t(matches.length + ' shown', '匹配 ' + matches.length + ' 道题')}</p>
    </header>
    {matches.length > 0 ? <div className="cp-table-wrap" ref={results}><table className="cp-table"><thead><tr>
      {columns.map(([column, label]) => {
        const direction = sort?.column === column ? sort.direction : undefined
        const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown
        const firstDirection = column === 'lastPracticed' ? 'descending' : 'ascending'
        const next = !direction ? firstDirection : direction === firstDirection
          ? (direction === 'ascending' ? 'descending' : 'ascending') : undefined
        return <th key={column} scope="col" aria-sort={direction}>
          <button type="button" className="cp-sort" onClick={() => setSort(next ? { column, direction: next } : undefined)}>
            <span>{label}</span><Icon size={13} aria-hidden="true"/>
          </button>
        </th>
      })}<th scope="col">{t('Queue','队列')}</th>
    </tr></thead><tbody>{matches.slice(0,limit).map((p, index) => <tr key={p.id} ref={index === limit - 1 ? lastRow : undefined}
      onContextMenu={e => {
        e.preventDefault()
        e.stopPropagation()
        showQueueMenu(p, e.currentTarget, e.clientX, e.clientY)
      }}
      onKeyDown={e => {
        if (!(e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return
        e.preventDefault()
        e.stopPropagation()
        const rect = e.currentTarget.cells[0].getBoundingClientRect()
        showQueueMenu(p, e.currentTarget, rect.left + 12, rect.bottom)
      }}>
      <td><NoteLink plugin={plugin} problem={p}/>{track === 'algorithm' && interviewEntry(p) &&
        <div className="cp-muted" title={studyPattern(p) + ' · ' + studySkill(p)}>{t('Companies', '公司数')} · {heat(p)}{!p.subpatterns.includes(studySkill(p)) && ' · ' + studySkill(p)}</div>}<details className="cp-row-details">
        <summary>{t('Details','详情')}</summary>
        <div className="cp-row-difficulty">{t('Difficulty','难度')} · <DifficultyBadge difficulty={p.difficulty}/></div>
        <div>Pattern · {p.patterns.join(' · ') || '—'}</div>
        <div>Sub-pattern · <SubpatternPills goals={p.goals}/></div>
        <div>{t('Last practiced','上次练习')} · {lastPracticed(p) || t('New','未练')}</div>
      </details></td>
      <td>{p.patterns.join(' · ') || '—'}</td>
      <td><SubpatternPills goals={p.goals}/></td>
      <td><DifficultyBadge difficulty={p.difficulty}/></td>
      <td>{lastPracticed(p) || t('New', '未练')}</td><td className="cp-row-action">{rowAction(p)}</td>
    </tr>)}</tbody></table>
    </div> : <div className="cp-empty">
      {!pools[track].length ? <>{t('Import problems above or add a link to start.', '可在上方导入题单或按链接新增题目。')}
        <Button onClick={() => plugin.openSettings()}>{t('Problem folder', '题库目录')} · {plugin.folder}</Button></>
        : !pool.length ? <>{LISTS[list]} · {t('0 members', '0 道题')} <Button onClick={() => { resetFilters(); switchPool(track) }}>{t('View all ', '查看全部 ') + pools[track].length}</Button></>
        : <>{t('No matching problems', '没有匹配的题目')} <Button onClick={resetFilters}>{t('Clear filters','清除筛选')}</Button></>}
    </div>}
  </section>
}

function ActivityPage({ plugin, picked, pick }: { plugin: CodingPlugin; picked: string; pick: (date: string) => void }) {
  const { t } = plugin
  const { day, activity: a } = plugin.today()
  const start = addDays(day, -364)
  const date = picked >= start && picked <= day ? picked : Object.keys(a.perDay).sort().at(-1) ?? day
  const [compact, setCompact] = useState(false)
  const calendar = useRef<HTMLDivElement>(null)
  const moveFocus = useRef(false)
  const year = calendarWeeks(day, 53)
  const selectedWeek = year.findIndex(week => week.includes(date))
  const endWeek = Math.max(12, selectedWeek + 1)
  const weeks = compact ? year.slice(endWeek - 12, endWeek) : year
  useLayoutEffect(() => {
    const box = calendar.current
    const cell = box?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!box || !cell) return
    const reveal = () => {
      const r = cell.getBoundingClientRect(), b = box.getBoundingClientRect()
      if (r.right > b.right) box.scrollLeft += r.right - b.right
      else if (r.left < b.left) box.scrollLeft += r.left - b.left
    }
    reveal()
    if (moveFocus.current) { cell.focus({preventScroll: true}); moveFocus.current = false }
    const observer = new ResizeObserver(reveal)
    observer.observe(box)
    return () => observer.disconnect()
  }, [date, compact])
  const rows = plugin.problems().filter(p => p.attempts.some(attempt => attempt.date === date))
  return <section className="cp-page"><header className="cp-page-heading"><h2>{t('Activity','练习活动')}</h2><span className="cp-muted">{start} — {day}</span></header>
    <dl className="cp-metrics">{[[t('Current streak','当前连续天数'),a.streak],[t('Longest streak','最长连续天数'),a.longest],[t('Active days','练习天数'),a.days],[t('Attempts','练习次数'),a.practices]].map(([label,value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <section className="cp-calendar-card"><div className="cp-page-heading"><h3>{t('Practice calendar','练习日历')}</h3>
      <button type="button" className="cp-button" aria-pressed={compact} onClick={() => setCompact(!compact)}>{t('12-week view','12 周视图')}</button></div>
      <div className="cp-calendar-grid"><div className="cp-weekdays" aria-hidden="true">{t('Mon Tue Wed Thu Fri Sat Sun','一 二 三 四 五 六 日').split(' ').map(s => <span key={s}>{s}</span>)}</div>
      <div className="cp-calendar-scroll" ref={calendar}><div className="cp-weeks" data-compact={compact}>{weeks.map(week => <div key={week[0]} className="cp-week"><small>{week.some(d => d.endsWith('-01')) ? Number(week.find(d=>d.endsWith('-01'))!.slice(5,7)) : ''}</small>{week.map(d => {
        const n = a.perDay[d] ?? 0
        if (d < start) return <span key={d} className="cp-day" style={{visibility:'hidden'}}/>
        const label = d + ' · ' + t(n + ' practices', n + ' 次练习')
        return <button type="button" key={d} data-day={d} className={'cp-day cp-level-' + Math.min(n,3)}
          aria-label={label} title={label} aria-pressed={d === date} tabIndex={d === date ? 0 : -1}
          onClick={() => pick(d)} onKeyDown={e => {
            const offset = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 7, ArrowLeft: -7 }[e.key]
            if (!offset) return
            e.preventDefault()
            const next = addDays(d, offset)
            if (next < start || next > day) return
            moveFocus.current = true
            pick(next)
          }}/>
      })}</div>)}</div></div></div>
      <div className="cp-page-heading">
        <p className="cp-muted" role="status">{date} · {a.perDay[date] ?? 0} {t('practices','次练习')}</p>
        <Button onClick={() => pick(plugin.day())}>{t('Today', '今天')}</Button>
      </div>
      <div className="cp-legend" aria-label={t('Daily practice count','每日练习次数')}>{[0,1,2,3].map(n =>
        <span key={n}><i aria-hidden="true" className={'cp-day cp-level-' + n}/>{n === 3 ? '3+' : n}</span>)}{t('practices / day','次 / 天')}</div>
    </section>
    <section className="cp-records"><div className="cp-page-heading"><h3>{t('Practice records','练习记录')}</h3>
      <input type="date" aria-label={t('Practice date','练习日期')} min={start} max={day} value={date} onChange={e=>pick(e.target.value)}/></div>
    {rows.map(p => <div key={p.id} className="cp-log-row"><NoteLink plugin={plugin} problem={p}/><span>{p.attempts.filter(at=>at.date===date).map(at=>ratingLabel(at.rating,t)).join(' · ')}</span></div>)}
    {!rows.length && <p className="cp-muted">{t('No ratings on this day.', '当天没有评级记录。')}</p>}
    </section>
    <InterviewProgress plugin={plugin}/>
    <ShadowReport problems={plugin.problems()} today={day} t={t}/>
  </section>
}

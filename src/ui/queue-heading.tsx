import { builtInProblems } from '../import-library'
import { inList, LISTS } from '../problem-lists'
import { BookOpenCheck, Check, CircleCheck, Maximize2, Minimize2, Plus } from 'lucide-react'
import { Button, Progress } from './controls'
import type { Translate } from '../strings'

export function QueueHeading({ t, pending, done, skipped, queueId, focused, toggle }: {
  t: Translate; pending: number; done: number; skipped: number; queueId: string; focused?: boolean; toggle?: () => void
}) {
  const total = done + pending + skipped
  return <>
    <div className="cp-rail-head">
      <h2 id={queueId + '-heading'}>{t("Today's practice", '今日练习')}</h2>
      <span className="cp-count" aria-live="polite">{t('Done ', '已完成 ')}{done} / {total}{skipped > 0 && t(' · Skipped ' + skipped, ' · 已跳过 ' + skipped)}</span>
      {!!pending && toggle && <Button className="cp-focus-toggle" variant="ghost" aria-controls={queueId}
        aria-pressed={focused} onClick={toggle}>
        {focused ? <Minimize2 aria-hidden="true"/> : <Maximize2 aria-hidden="true"/>}
        {focused ? t('Exit focus', '退出专注') : t('Focus mode','专注模式')}
      </Button>}
    </div>
    <Progress value={total ? done * 100 / total : 0} aria-label={t('Daily progress', '今日进度')} aria-valuetext={t(done + ' of ' + total + ' done', '已完成 ' + done + ' / ' + total)}/>
  </>
}

export function StarterLibrary({ t, folder, add, settings }: { t: Translate; folder: string; add: () => void; settings: () => void }) {
  const count = (key: 'core' | 'hot' | 'design') => builtInProblems.filter(p => inList(p, key)).length
  return <>
    <dl className="cp-starter-lists">
      <div><dt><a href="https://www.techinterviewhandbook.org/best-practice-questions/" target="_blank" rel="noopener noreferrer">Blind 75</a></dt><dd>Yangshun Tay</dd></div>
      {[150, 250].map(size => <div key={size}><dt><a href={'https://neetcode.io/practice/practice/neetcode' + size} target="_blank" rel="noopener noreferrer">NeetCode {size}</a></dt><dd>NeetCode</dd></div>)}
      <div><dt>{LISTS.leetcode} · {builtInProblems.length}</dt><dd>{LISTS.lc75} · {LISTS.hot100} · {LISTS.top150}</dd></div>
      <div><dt>{LISTS.core} · {count('core')}</dt><dd>{LISTS.hot} · {count('hot')}</dd></div>
      <div><dt>{LISTS.design} · {count('design')}</dt><dd>LeetCode</dd></div>
    </dl>
    <p className="cp-starter-folder">{t('Problem folder', '题库目录')}<code>{folder}</code></p>
    <div className="cp-toolbar"><Button variant="default" onClick={add}><Plus/>{t(`Import ${builtInProblems.length} algorithms`, `导入 ${builtInProblems.length} 道算法题`)}</Button>
      <Button onClick={settings}>{t('Choose problem folder', '选择题库目录')}</Button></div>
  </>
}

export function SessionEnd({ t, done, skipped, pick, emptyLibrary, folder, add, settings }: {
  t: Translate; done: number; skipped: number; emptyLibrary: boolean; folder: string; add: () => void; settings: () => void; pick: () => void
}) {
  if (emptyLibrary) return <section className="cp-session-end">
    <BookOpenCheck aria-hidden="true"/><h2>{t('Your problem library is empty', '题库里还没有题目')}</h2>
    <StarterLibrary t={t} folder={folder} add={add} settings={settings}/>
  </section>
  const complete = done > 0 && skipped === 0
  return <section className={complete ? 'cp-session-end cp-session-complete' : 'cp-session-end'}>
    {!complete && <CircleCheck aria-hidden="true"/>}
    {complete ? <>
      <h2><Check aria-hidden="true"/>{t("Today's queue is complete", '今日队列已完成')}</h2>
      <p>{done} <span>{t(done === 1 ? 'problem' : 'problems', '道')}</span></p>
    </> : skipped > 0 ? <>
      <h2>{t('No more problems in today’s queue', '今日队列已处理完')}</h2>
      <p>{t('Completed ' + done + ' · Skipped ' + skipped, '完成 ' + done + ' 道 · 跳过 ' + skipped + ' 道')}</p>
    </> : <h2>{t('No problems scheduled', '今日暂无待练题目')}</h2>}
    <Button variant="default" className="cp-extra-practice" aria-haspopup="dialog" onClick={pick}><Plus aria-hidden="true"/>{t('Add practice problems', '追加练习')}</Button>
  </section>
}

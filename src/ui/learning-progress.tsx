import { useMemo, useState } from 'react'
import type CodingPlugin from '../main'
import { learningTrends } from '../learning-trends'
import { durationLabel } from '../practice-session'
import { causeLabel } from '../strings'
import { LISTS } from '../problem-lists'
import { PatternPractice } from './pattern-practice'
import { Button } from './controls'

export function LearningProgress({ plugin, day }: { plugin: CodingPlugin; day: string }) {
  const { t, patternDefinitions, config } = plugin
  const [span, setSpan] = useState(30)
  const [all, showAll] = useState(false)
  const problems = plugin.problems()
  const mode = plugin.patternLocation?.mode ?? 'interview'
  const { current, previous, topics, weakCount, causes } = useMemo(
    () => learningTrends(problems, day, span, config.practiceScope, mode, patternDefinitions),
    [problems, day, span, config.practiceScope, mode, patternDefinitions])
  const prompts = {
    idea: t('Describe a brute-force approach before optimizing.', '先口述暴力解法，再找可优化的步骤。'),
    algorithm: t('Compare two candidate algorithms against the constraints.', '结合题目约束比较两种候选算法。'),
    edge: t('Write tests for the smallest legal input and boundary values.', '先写最小合法输入和边界值测试。'),
    implementation: t('Trace a small example line by line.', '用一个小例子逐行跟踪变量变化。'),
    complexity: t('Estimate time and space for the largest input.', '按最大输入规模估算时间和空间。'),
    timeout: t('Set a time budget and start the timer.', '先定时间预算，再开始计时。'),
  }
  const rate = (stats: typeof current) => stats.percent === null ? '—' : stats.percent + '%'
  const independent = (stats: typeof current) => stats.independentRate === null ? '—' : stats.independentRate + '%'
  function time({ seconds }: typeof current) {
    if (!seconds) return '—'
    if (seconds < 3600) return durationLabel(seconds) + t(' min', ' 分')
    const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60)
    return t(hours + 'h ' + minutes + 'm', hours + '时' + minutes + '分')
  }
  const measures = [
    [t('Problems rated','已评级题目'), current.practiced, previous.practiced],
    [t('Newly mastered','新增掌握'), current.mastered, previous.mastered],
    [t('Independent solve rate','独立完成率'), independent(current), independent(previous)],
    [t('Timed practice','计时合计'), time(current), time(previous)],
    [t('Repeated Again or Hard','反复重来或吃力'), current.repeated, previous.repeated],
    [t('Good / Easy on review','复习良好或轻松占比'), rate(current), rate(previous)],
  ] as const
  return <div className="cp-trends">
    <section className="cp-calendar-card">
      <div className="cp-page-heading">
        <h3>{t('Learning trends','学习趋势')} · {LISTS[config.practiceScope]}</h3>
        <div role="group" aria-label={t('Time window','统计周期')}>
          {[7,30].map(n => <Button key={n} variant={n === span ? 'default' : 'ghost'} aria-pressed={n === span}
            onClick={() => setSpan(n)}>{t(n + ' days', '近 ' + n + ' 天')}</Button>)}
        </div>
      </div>
      <div role="status">
        <div className="cp-trend-dates">
          <small>{current.start} – {current.end}</small>
          <small>{t('Previous','上期')} {previous.start} – {previous.end}</small>
        </div>
        <dl className="cp-trend-metrics">{measures.map(([label, value, before]) =>
          <div key={label}><dt>{label}</dt><dd>{value} <small>{t('Previous','上期')} {before}</small></dd></div>)}</dl>
      </div>
      <details className="cp-trend-help">
        <summary>{t('How this is counted','统计说明')} · {t('Independent','独立完成')} {current.marked ? current.independent + '/' + current.marked : t('No labels','未标记')}
          {' · '}{t('Previous','上期')} {previous.marked ? previous.independent + '/' + previous.marked : t('No labels','未标记')}</summary>
        <p>{t('Only explicitly marked outcomes count toward the independent solve rate. Time includes timed ratings only.',
          '独立完成率只统计手动标记的作答结果，分母包括提示后完成和未完成。计时合计只统计记录了耗时的评级。')}</p>
        <p>{t('Good or Easy reviews','跨日复习良好或轻松')} {current.positive}/{current.reviews}
          {' · '}{t('Previous','上期')} {previous.positive}/{previous.reviews}</p>
        <p>{t('Excludes suspended problems and backfills. Only the last rating each day counts. Newly mastered compares the start and end of each period. Repeated means Again or Hard on at least two days. Review rates exclude first attempts and need three reviews.',
          '不含暂停题和补录。每天每题取末次正式评级。新增掌握指期初未掌握、期末已掌握。反复指至少两天评为重来或吃力。复习占比不含首次评级，少于 3 次跨日复习时不显示百分比。')}</p>
      </details>
    </section>
    <div className="cp-practice-insights">
      <section className="cp-calendar-card">
        <h3>{t('Error causes','错因分析')} · {t(span + ' days', '近 ' + span + ' 天')}</h3>
        {causes.length ? causes.map(({ cause, count, problems }) => {
          const name = causeLabel(cause, t)
          return <details className="cp-topic cp-cause-group" key={JSON.stringify([day, plugin.folder, config.practiceScope, span, cause])}>
            <summary>{name} <small>· {count} {t('occurrences','次')} · {problems.length} {t('problems','题')}</small>
              <span className="cp-cause-track"><span style={{ width: 100 * count / causes[0].count + '%' }}/></span>
            </summary>
            <p>{prompts[cause]}</p>
            <PatternPractice plugin={plugin} pattern={{ name, problems, sections: [{ name, problems }] }}/>
          </details>
        }) : <p className="cp-muted">{t('No causes tagged in this period.', '这段时间没有标记错因。')}</p>}
      </section>
      <section className="cp-calendar-card">
        <h3>{t('Current weak topics','当前薄弱知识点')} · {weakCount} {t(weakCount === 1 ? 'problem' : 'problems','题')}</h3>
        {topics.length ? <>
          <p className="cp-muted">{t('Latest rating was Again. A problem can appear in several topics.',
            '最近一次正式评级为重来。一题可能涉及多个知识点。')}</p>
          {(all ? topics : topics.slice(0,3)).map(topic => {
            const name = topic.sections[0].name
            return <details className="cp-topic" key={JSON.stringify([day, plugin.folder, config.practiceScope, mode, topic.name, name])}>
              <summary>{topic.name} / {name} <small>· {topic.problems.length} {t(topic.problems.length === 1 ? 'problem' : 'problems','题')}</small></summary>
              <PatternPractice plugin={plugin} pattern={topic}/>
              {topic.problems.map(p => <Button key={p.id} variant="ghost"
                onClick={() => plugin.run(() => plugin.openNote(p))}>{p.number}. {p.title}</Button>)}
            </details>
          })}
          {topics.length > 3 && <Button variant="ghost" aria-expanded={all} onClick={() => showAll(!all)}>
            {all ? t('Show fewer','收起') : t('Show all topics','查看全部知识点') + ' · ' + topics.length}
          </Button>}
        </> : <p className="cp-muted">{t('No active problems rated Again in this list.', '当前题单暂无最近评为重来的在练题目。')}</p>}
      </section>
    </div>
  </div>
}

import { useMemo, useState } from 'react'
import { RATINGS, type Problem } from '../model'
import { shadowReport } from '../shadow'
import { ratingDescription, ratingLabel, type Translate } from '../strings'

type Props = { problems: Problem[]; today: string; t: Translate }
export function ShadowReport(props: Props) {
  const [expanded, setExpanded] = useState(false)
  return <details className="cp-calendar-card cp-shadow" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>{props.t('FSRS trial', 'FSRS 试算')}</summary>
    {expanded && <ReportBody {...props}/>}
  </details>
}

function ReportBody({ problems, today, t }: Props) {
  const { recorded, historical, workload } = useMemo(() => shadowReport(problems, today), [problems, today])
  const percent = (total: number, count: number) => count ? (100 * total / count).toFixed(1) + '%' : '—'
  return <>
    <p>{t('FSRS estimates the chance of solving a problem independently on a later day. Its target is 90%. Your practice queue uses the current schedule.',
      'FSRS 估计隔天再做时独立解出的概率，目标为 90%。今日队列仍按现行规则生成。')}</p>
    <div className="cp-table-wrap"><table className="cp-table"><thead><tr>
      {[t('Cross-day reviews','跨日复习'), t('Samples','样本数'), t('Mean prediction','平均预测'), t('Non-Again ratings','非重来占比')].map(label => <th key={label} scope="col">{label}</th>)}
    </tr></thead><tbody>{([[t('Recorded at review','本次更新后实测'), recorded], [t('Historical replay','历史回放'), historical]] as const).map(
      ([label, stats]) => <tr key={label}><th scope="row">{label}</th><td>{stats.count}</td><td>{percent(stats.probabilitySum, stats.count)}</td><td>{percent(stats.successes, stats.count)}</td></tr>
    )}</tbody></table></div>
    {!recorded.count && <p>{t('Recorded samples start with your next cross-day review.', '下次跨日复习后开始累计实测样本。')}</p>}
    <p className="cp-muted">{t('First attempts are excluded. Same-day corrections count once. This trial uses ratings, separately from marked outcomes.',
      '只统计跨日复习，同一天改评只算一次。试算只使用评级，独立完成率另按作答标记统计。')}</p>
    <h4>{t('Reviews due in the next 7 days','未来 7 天到期题量')}</h4>
    <div className="cp-table-wrap"><table className="cp-table"><thead><tr><th scope="col">{t('Schedule','排期')}</th>{workload.map((d, i) =>
      <th key={d.date} scope="col">{i ? d.date.slice(5) : t('Today','今天')}</th>)}</tr></thead><tbody>
      {(['live', 'shadow'] as const).map(key => <tr key={key}><th scope="row">{key === 'live' ? t('Current','现行规则') : 'FSRS'}</th>
        {workload.map(d => <td key={d.date}>{d[key]}</td>)}</tr>)}
    </tbody></table></div>
    <p className="cp-muted">{t('Today includes overdue reviews. Counts show the next due date of each active problem, before daily limits.',
      '今天包含逾期题。每道参与排期的题只计下一次到期，题量按每日配额截断前计算。')}</p>
    <details><summary>{t('Rating guide','四档评级说明')}</summary><dl>{RATINGS.map(r => <div key={r}><dt>{ratingLabel(r,t)}</dt><dd>{ratingDescription(r,t)}</dd></div>)}</dl></details>
  </>
}

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Checkbox, Input } from './controls'
import { mlProblems } from '../import-library'
import { findProblemByUrl } from '../identity'
import { parseLink } from '../notes'
import type CodingPlugin from '../main'
import { displayTitle } from '../model'
import { errorText, queueStatusLabel, type Translate } from '../strings'

export type AddValues = { url: string; title: string; difficulty: string; companies: string[]; queue: boolean }

export function AddForm({ t, plugin, save, close }: {
  t: Translate; plugin: CodingPlugin; save: (values: AddValues) => Promise<void>; close: () => void
}) {
  useSyncExternalStore(plugin.subscribeQueue, () => plugin.today())
  const problems = plugin.problems()
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [companies, setCompanies] = useState('')
  const [queue, setQueue] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field: 'url' | 'title' | 'form'; message: string }>()
  const submitting = useRef(false)
  const linkField = useRef<HTMLInputElement>(null)
  const titleField = useRef<HTMLInputElement>(null)
  const uid = useId()
  const link = (() => {
    try { return parseLink(url) } catch { return undefined }
  })()
  const existing = link && (findProblemByUrl(problems, link)
    ?? (link.source !== 'leetcode' ? problems.find(p => p.id === link.source + ':' + link.slug) : undefined))
  const status = existing && plugin.queueStatus(existing)
  const [draftUrl, setDraftUrl] = useState('')
  const hasDetails = !!(title || difficulty || companies)
  const changedProblem = !!link && !existing && hasDetails && !!draftUrl && draftUrl !== link.url
  function adoptDraft(clear: boolean) {
    if (clear) { setTitle(''); setCompanies(''); setDifficulty('') }
    setDraftUrl(link?.url ?? '')
  }
  const entry = link?.source === 'deepml' ? mlProblems.find(p => p.number === Number(link.slug)) : undefined
  const needTitle = !!link && link.source !== 'leetcode' && !existing && !entry
  useEffect(() => { linkField.current?.focus() }, [])
  const message = (field: 'url' | 'title' | 'form') => error?.field === field && <small id={uid + field} role="alert" className="cp-field-error">{error.message}</small>
  async function submit() {
    if (submitting.current || changedProblem) return
    if (!link) {
      setError({ field: 'url', message: t('Enter a supported problem URL.', '请输入支持的题目链接。') })
      linkField.current?.focus()
      return
    }
    if (needTitle && !title.trim()) {
      setError({ field: 'title', message: t('Enter a title for this problem.', '请填写这道题的标题。') })
      titleField.current?.focus()
      return
    }
    submitting.current = true
    setBusy(true)
    setError(undefined)
    try { await save({ url, title, difficulty, companies: [...new Set(companies.split(/[,，]/).map(v => v.trim()).filter(Boolean))], queue }) }
    catch (e) { setError({ field: 'form', message: errorText(e, t) }) }
    finally { setBusy(false); submitting.current = false }
  }
  return <form className="cp-add-form" noValidate onSubmit={e => { e.preventDefault(); void submit() }}>
    <label>{t('Problem URL', '题目链接')}<Input type="url" placeholder="https://leetcode.com/problems/…" ref={linkField}
      value={url} disabled={busy} aria-invalid={error?.field === 'url'} aria-describedby={uid + 'hint' + (error?.field === 'url' ? ' ' + uid + 'url' : '')}
      onBlur={() => { if (url.trim() && !link) setError({ field: 'url', message: t('Enter a supported problem URL.', '请输入支持的题目链接。') }) }}
      onChange={e => { setUrl(e.target.value); setError(undefined) }}/></label>
    <small id={uid + 'hint'}>LeetCode · leetcode.cn · FastPrep · Deep-ML</small>
    {message('url')}
    {changedProblem && <div role="group" className="cp-draft-choice" aria-label={t('Details from the previous URL','上一题的资料')}>
      <p>{t('The title, difficulty and tags belong to the previous URL.', '标题、难度和公司标签来自上一道题。')}</p>
      <Button onClick={() => adoptDraft(true)}>{t('Clear previous details', '清空上一题资料')}</Button>
      <Button onClick={() => adoptDraft(false)}>{t('Use these details', '沿用资料')}</Button>
    </div>}
    {existing ? <p className="cp-muted">{t('Already in library', '题库中已有此题')} · {displayTitle(existing)}</p> : link && !changedProblem && <>
      <label>{needTitle ? t('Title (required)', '题目标题（必填）') : t('Title override', '自定义标题（可选）')}
        <Input value={title} ref={titleField} required={needTitle} disabled={busy} aria-invalid={error?.field === 'title'} aria-describedby={error?.field === 'title' ? uid + 'title' : undefined}
          placeholder={needTitle ? undefined : entry?.title ?? t('Look up on LeetCode', '默认从 LeetCode 获取')} onChange={e => { setDraftUrl(link.url); setTitle(e.target.value); setError(undefined) }}/></label>
      {message('title')}
      <details className="cp-extra-fields"><summary>{t('Difficulty and company tags', '难度与公司标签')}</summary>
        <label>{t('Difficulty', '难度')}<select value={difficulty} disabled={busy} onChange={e => { setDraftUrl(link.url); setDifficulty(e.target.value) }}>
          <option value="">{t('Automatic or unknown', '自动查询或留空')}</option>
          <option value="Easy">{t('Easy', '简单')}</option><option value="Medium">{t('Medium', '中等')}</option><option value="Hard">{t('Hard', '困难')}</option>
        </select></label>
        <label>{t('Company tags', '公司标签')}<Input value={companies} disabled={busy} placeholder={t('Separate with commas', '用逗号分隔')} onChange={e => { setDraftUrl(link.url); setCompanies(e.target.value) }}/></label>
      </details>
    </>}
    {status ? <p role="status">{queueStatusLabel(status,t)}</p> : <div className="cp-add-to-queue"><Checkbox id={uid} checked={queue} disabled={busy} onCheckedChange={v => setQueue(v === true)}/><label htmlFor={uid}>{t('Add to today', '加入今日队列')}</label></div>}
    {message('form')}
    <div className="cp-form-actions"><Button variant="ghost" type="button" disabled={busy} onClick={close}>{t('Cancel', '取消')}</Button>
      <Button type="submit" variant="default" disabled={busy || changedProblem}>{busy ? (link?.source === 'leetcode' && !existing ? t('Looking up LeetCode…', '正在查询 LeetCode…') : t('Saving…', '正在保存…')) : existing ? queue && !status ? t('Add to today', '加入今日队列') : t('Done', '完成') : t('Create note', '创建题目笔记')}</Button></div>
  </form>
}

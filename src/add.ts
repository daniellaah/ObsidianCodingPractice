import { Modal, Notice, requestUrl } from 'obsidian'
import { isRecord } from './config'
import { mlProblems } from './import-library'
import { findProblemByUrl, problemUrl } from './identity'
import type CodingPlugin from './main'
import { DIFFICULTIES, displayTitle, type Difficulty, type Problem } from './model'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { AddProblemError, queueStatusLabel } from './strings'
import { AddForm } from './ui/add-form'
import { FOLDERS, noteText, notePath, parseLink, type NewProblem } from './notes'

const QUESTION = 'query q($s: String!) { question(titleSlug: $s) { questionFrontendId title difficulty } }'

/** A LeetCode problem's number, title and difficulty; null when LeetCode cannot be reached. */
export async function lookup(slug: string): Promise<{ number: number; title: string; difficulty: Difficulty } | null> {
  let question: unknown
  try {
    const response = await requestUrl({ url: 'https://leetcode.com/graphql', method: 'POST', contentType: 'application/json',
      headers: { Referer: `https://leetcode.com/problems/${slug}/` }, body: JSON.stringify({ query: QUESTION, variables: { s: slug } }), throw: false })
    if (response.status !== 200) return null
    const payload: unknown = response.json
    if (!isRecord(payload) || !isRecord(payload.data) || !Object.hasOwn(payload.data, 'question')) return null
    question = payload.data.question
  } catch { return null }
  if (!question) throw new AddProblemError('unknown-slug', slug)
  if (!isRecord(question) || typeof question.title !== 'string') return null
  const number = Number(question.questionFrontendId)
  if (!Number.isInteger(number) || number <= 0 || !question.title) return null
  return { number, title: question.title, difficulty: DIFFICULTIES.includes(question.difficulty as Difficulty) ? question.difficulty as Difficulty : 'Unknown' }
}

/** Create the note for a problem the library does not have. A problem that already has a note keeps it unchanged. */
export async function addProblem(plugin: CodingPlugin, input: { url: string; title: string; difficulty: string; companies: string[]; queue: boolean }):
  Promise<{ problem: Pick<Problem, 'number' | 'title'>; created: boolean; queueMessage: string }> {
  const link = parseLink(input.url)
  plugin.assertUnambiguous('', link.url.replace(/\/$/, ''))
  plugin.assertUnambiguous('', problemUrl(link.url))
  let existing = findProblemByUrl(plugin.problems(), link)
  let fresh: NewProblem | null = null
  if (!existing) {
    const title = input.title.trim()
    const difficulty = DIFFICULTIES.includes(input.difficulty as Difficulty) ? input.difficulty as Difficulty : null
    if (link.source === 'leetcode') {
      const found = await lookup(link.slug)
      if (!found) throw new Error('LeetCode could not be reached for the problem number. Try again in a moment.')
      const id = `leetcode:${found.number}`
      existing = plugin.problems().find(problem => problem.id === id)
      if (!existing) fresh = { id, source: 'leetcode', number: found.number, title: title || found.title, url: link.url,
        difficulty: difficulty ?? found.difficulty, companies: input.companies }
    } else {
      const id = link.source + ':' + link.slug
      existing = plugin.problems().find(problem => problem.id === id)
      if (!existing) {
        const entry = mlProblems.find(p => p.id === id)
        if (!title && !entry) throw new Error(link.source === 'deepml' ? 'Enter the title for a new Deep-ML problem' : 'Enter the title for a new FastPrep problem')
        fresh = { ...entry, id, source: link.source, number: link.source === 'deepml' ? Number(link.slug) : null,
          title: title || entry!.title, url: link.url, difficulty: difficulty ?? entry?.difficulty ?? 'Unknown', companies: input.companies }
      }
    }
  }
  plugin.assertUnambiguous(fresh?.id ?? existing!.id, problemUrl(link.url))
  if (fresh) {
    const folder = `${plugin.folder}/${FOLDERS[fresh.source]}`
    if (!plugin.app.vault.getFolderByPath(folder)) await plugin.app.vault.createFolder(folder)
    const path = notePath(plugin.folder, fresh)
    plugin.assertUnambiguous(fresh.id, link.url.replace(/\/$/, ''))
    if (plugin.app.vault.getAbstractFileByPath(path)) throw new AddProblemError('name-conflict', path.split('/').pop()!)
    plugin.assertUnambiguous(fresh.id, problemUrl(link.url))
    await plugin.app.vault.create(path, noteText(fresh, plugin.config.fields))
  }
  const id = fresh?.id ?? existing!.id
  const added = input.queue && await plugin.addToQueue(id, !!fresh)
  const status = existing && plugin.queueStatus(existing)
  const queueMessage = added ? plugin.t('Added to today','已加入今天') : status ? queueStatusLabel(status,plugin.t) : ''
  return { problem: fresh ?? existing!, created: !!fresh, queueMessage }
}

export class AddProblemModal extends Modal {
  private root?: Root
  constructor(private plugin: CodingPlugin) { super(plugin.app) }

  override onOpen() {
    const { t } = this.plugin
    this.setTitle(t('Add a problem by link', '按链接新增题目'))
    this.modalEl.addClass('cp-ui', 'cp-add-modal')
    this.root = createRoot(this.contentEl)
    this.root.render(createElement(AddForm, { t, plugin: this.plugin, close: () => this.close(), save: async values => {
      const result = await addProblem(this.plugin, values)
      const name = displayTitle(result.problem)
      new Notice([result.created ? t('Note created', '已创建题目笔记') : t('Already in library','已在题库'), name, result.queueMessage].filter(Boolean).join(' · '))
      this.close()
    } }))
  }

  override onClose() { this.root?.unmount(); this.root = undefined }
}

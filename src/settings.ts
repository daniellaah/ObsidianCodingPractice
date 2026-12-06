import { LISTS } from './problem-lists'
import { Modal, Notice, PluginSettingTab, Setting, normalizePath, type ButtonComponent, type SettingDefinitionRender } from 'obsidian'
import { defaultSettings, fieldNames, promptTemplate, queueRules, sameRules, type Settings } from './config'
import { practicePrompt } from './notes'
import type CodingPlugin from './main'
import type { Limits } from './model'

export function previewPrompt(folder: string, date: string, template: string) {
  return practicePrompt({ title: 'Two Sum', number: 1, id: 'leetcode:1', path: folder + '/Two Sum.md',
    url: 'https://leetcode.com/problems/two-sum/' }, date, template)
}

class ReplanQueueModal extends Modal {
  constructor(private plugin: CodingPlugin, private rules: Limits, private day: string, private folder: string) {
    super(plugin.app)
  }

  override onOpen() {
    const { t } = this.plugin
    this.setTitle(t('Replan today’s remaining practice queue?', '是否重新规划今天的待练队列？'))
    this.contentEl.createEl('p', { text: t('Rules saved. Yes replaces pending problems, including manual additions and ordering. Completed practice counts toward the new limits. No keeps today’s queue and uses the new rules for extra batches and future days.',
      '新规则已保存。选“是”会重新选取待练题，清除手动加题和排序，已完成的练习计入新配额。选“否”会保留当前队列，下次追加练习或生成每日队列时使用新规则。') })
    const actions = this.contentEl.createDiv({ cls: 'modal-button-container' })
    const yes = actions.createEl('button', { text: t('Yes', '是') })
    const no = actions.createEl('button', { cls: 'mod-cta', text: t('No', '否') })
    no.onclick = () => this.close()
    yes.onclick = () => this.plugin.run(async () => {
      if (yes.disabled) return
      yes.disabled = no.disabled = true
      try {
        if (!this.plugin.ready) {
          new Notice(t('Wait for the problem library to finish indexing, then try again.', '请等待题库索引完成后重试。'))
          return
        }
        if (!await this.plugin.replanToday(this.day, this.folder, this.rules)) {
          new Notice(t('Could not replan. Check the current day, problem folder and rules.', '无法重排，请检查当前日期、题库目录和规则。'))
        }
        this.close()
      } finally {
        yes.disabled = no.disabled = false
      }
    })
    no.focus()
  }

  override onClose() {
    this.contentEl.empty()
  }
}

type SettingRow = Omit<SettingDefinitionRender, 'render' | 'visible' | 'desc'> & {
  render: (setting: Setting) => void
  desc?: string
}

type SettingsSection = { type: 'group'; heading: string; items: SettingRow[] }

export class PracticeSettings extends PluginSettingTab {
  constructor(private plugin: CodingPlugin) { super(plugin.app, plugin) }

  private draft?: Limits
  override hide() { this.draft = undefined }

  private refreshSettings() {
    if (typeof this.update === 'function') this.update()
    else this.display()
  }

  // Before Obsidian 1.13 the host calls display() directly.
  override display() {
    const root = this.containerEl
    root.empty()
    for (const section of this.getSettingDefinitions()) {
      new Setting(root).setName(section.heading).setHeading()
      for (const def of section.items) {
        const setting = new Setting(root).setName(def.name)
        if (def.desc) setting.setDesc(def.desc)
        def.render(setting)
      }
    }
  }

  override getSettingDefinitions(): SettingsSection[] {
    const { config: s, t } = this.plugin
    const save = (index = false, rebuild = false) => this.plugin.run(() => this.plugin.settingsChanged(index, rebuild))
    const sections: SettingsSection[] = []
    const section = (en: string, zh: string) => {
      const items: SettingRow[] = []
      sections.push({ type: 'group', heading: t(en, zh), items })
      return items
    }
    let rows = section('General', '通用')
    const row = (en: string, zh: string, draw: (setting: Setting) => void, desc?: string) => rows.push({
      name: t(en, zh), desc, render: setting => {
        // update() can reuse a row. Its custom children belong to the previous render.
        setting.settingEl.querySelectorAll('.cp-template-tools, .cp-template-preview, .cp-field-error').forEach(el => el.remove())
        draw(setting)
        for (const control of setting.controlEl.querySelectorAll('input, select:not([aria-hidden=true]), textarea')) {
          setting.nameEl.id ||= crypto.randomUUID()
          control.setAttribute('aria-labelledby', setting.nameEl.id)
          if (setting.descEl.textContent) {
            setting.descEl.id ||= crypto.randomUUID()
            control.setAttribute('aria-describedby', setting.descEl.id)
          }
        }
      },
    })
    const issue = (input: HTMLInputElement | HTMLTextAreaElement, message: string, saved: string) => {
      const setting = input.closest('.setting-item')!
      if (setting.querySelector('.cp-field-error')) return
      const hint = setting.querySelector('.setting-item-info')!.createDiv({ cls: 'cp-field-error' })
      const text = hint.createDiv({ text: message, attr: { role: 'alert', id: crypto.randomUUID() } })
      const description = input.getAttribute('aria-describedby') ?? ''
      input.setAttribute('aria-describedby', [description,text.id].filter(Boolean).join(' '))
      input.setAttribute('aria-invalid', 'true')
      function clear() {
        hint.remove()
        input.removeAttribute('aria-invalid')
        if (description) input.setAttribute('aria-describedby', description)
        else input.removeAttribute('aria-describedby')
      }
      input.addEventListener('input', clear, { once: true, capture: true })
      hint.createEl('button', { text: t('Restore saved value','恢复原值') }).onclick = () => {
        input.value = saved
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.focus()
      }
    }
    row('Problem folder', '题库目录', folderRow => folderRow.addText(input => {
      input.setValue(s.folder)
      const suggestions = folderRow.controlEl.createEl('datalist', {attr: {id: crypto.randomUUID()}})
      for (const folder of this.app.vault.getAllFolders()) suggestions.createEl('option', {value: folder.path})
      input.inputEl.setAttribute('list', suggestions.id)
      input.inputEl.onblur = () => {
        const folder = normalizePath(input.getValue().trim())
        if (folder === s.folder) return
        if (!folder || !this.app.vault.getFolderByPath(folder) || folder === '/') {
          issue(input.inputEl, t('Choose an existing folder inside this vault.', '请填写当前 Vault 中已有的题库文件夹。'), s.folder)
          return
        }
        s.folder = folder
        save(true)
      }
    }))
    row('Language', '界面语言', setting => setting.addDropdown(d => d.addOptions({ auto: t('Follow Obsidian', '跟随 Obsidian'), en: 'English', zh: '中文' })
      .setValue(s.language).onChange(value => {
        s.language = value as Settings['language']
        this.plugin.refreshCommands()
        save()
        this.refreshSettings()
      })))
    const scheduled = this.plugin.scheduledRules
    const baseline = queueRules(scheduled?.rules ?? s)
    const draft = this.draft ?? { ...baseline }
    rows = section('Daily queue rules', '每日出题规则')
    const saveDescription = scheduled
      ? t('Editing the rules scheduled for ' + scheduled.from + '.', '正在编辑将于 ' + scheduled.from + ' 生效的规则。')
      : t('Save changes, then choose whether to replan today’s queue.', '保存规则后可选择是否重排今天的队列。')
    let saveButton: ButtonComponent | undefined
    const invalid = new Set<string>()
    const updateSave = () => {
      this.draft = draft
      saveButton?.setDisabled(invalid.size > 0 || (!scheduled && sameRules(draft, baseline)))
    }
    const numeric = (key: 'reviewLimit' | 'newLimit' | 'stableDays', en: string, zh: string, min: number, max: number, desc?: string) =>
      row(en, zh, setting => setting.addText(input => {
        input.inputEl.type = 'number'
        input.inputEl.min = String(min)
        input.inputEl.max = String(max)
        const initial = key === 'stableDays' ? s.stableDays : draft[key]
        input.setValue(String(initial))
        const edit = () => {
          const raw = input.getValue().trim(), n = Number(raw)
          if (!raw || !Number.isInteger(n) || n < min || n > max) {
            if (key !== 'stableDays') invalid.add(key)
            issue(input.inputEl, t(`Enter a whole number from ${min} to ${max}.`, `请输入 ${min} 至 ${max} 的整数。`),
              String(key === 'stableDays' ? s.stableDays : baseline[key]))
          } else if (key === 'stableDays') {
            if (s.stableDays !== n) { s.stableDays = n; save(false, true) }
          } else {
            invalid.delete(key)
            draft[key] = n
          }
          updateSave()
        }
        if (key === 'stableDays') input.inputEl.onblur = edit
        else input.inputEl.oninput = edit
      }), desc)
    const policy = <K extends 'practiceScope' | 'mixPolicy'>(key: K, en: string, zh: string,
      desc: string, options: Record<Limits[K], string>) =>
      row(en, zh, setting => setting.addDropdown(d => d.addOptions(options).setValue(draft[key]).onChange(value => {
        draft[key] = value as Limits[K]
        updateSave()
      })), desc)
    policy('practiceScope', 'Daily practice scope', '每日练习范围',
      t('Choose the list for automatic picks and queue suggestions.', '自动出题和队列中的选题建议都使用此题库。'), {
        all: t('All', '全部'), blind75: LISTS.blind75, neetcode150: LISTS.neetcode150, neetcode250: LISTS.neetcode250,
      })
    numeric('reviewLimit', 'Daily review limit', '每日复习题上限', 0, 10000,
      t('Reviews start with the earliest due date.', '先选到期日最早的复习题。'))
    numeric('newLimit', 'Daily new problem limit', '每日新题上限', 0, 10000)
    row('Maximum patterns for daily new problems', '每日新题最多覆盖几个 Pattern', setting => setting.addText(input => {
      input.inputEl.type = 'number'
      input.inputEl.min = '1'
      input.setPlaceholder(t('Unlimited', '不限')).setValue(draft.patternLimit ? String(draft.patternLimit) : '')
      input.onChange(raw => {
        const value = Number(raw)
        if (input.inputEl.validity.badInput || (raw !== '' && (!Number.isSafeInteger(value) || value < 1))) {
          invalid.add('patternLimit')
          issue(input.inputEl, t('Enter a positive whole number or leave blank.', '请输入正整数，或留空。'),
            baseline.patternLimit ? String(baseline.patternLimit) : '')
        } else {
          invalid.delete('patternLimit')
          draft.patternLimit = value
        }
        updateSave()
      })
    }))
    policy('mixPolicy', 'Queue order', '新旧题排列方式',
      t('Order the selected problems. Random order is stable for the day.', '排列已选中的题目。随机顺序在当天固定。'), {
        'reviews-first': t('Reviews first', '先复习后新题'), 'new-first': t('New problems first', '先新题后复习'),
        interleave: t('Alternate review and new', '复习和新题交替'), random: t('Random', '随机'),
      })
    row('Save daily rules', '保存每日规则', setting => setting.addButton(button => {
      saveButton = button.setButtonText(t('Save rules', '保存规则')).setCta().onClick(() => this.plugin.run(async () => {
        if (invalid.size || button.buttonEl.disabled) return
        const rules = { ...draft }, day = this.plugin.day(), folder = this.plugin.folder
        button.setDisabled(true)
        let saved = false
        try {
          saved = await this.plugin.saveRules(rules, day)
          if (!saved) {
            new Notice(t('The practice day changed. Save the rules again.', '练习日期已变化，请重新保存规则。'))
            return
          }
          this.draft = undefined
          this.refreshSettings()
          new ReplanQueueModal(this.plugin, rules, day, folder).open()
        } finally {
          if (!saved && button.buttonEl.isConnected) updateSave()
        }
      }))
      updateSave()
    }), saveDescription)
    rows = section('Review status', '复习状态')
    numeric('stableDays', 'Stable after this review interval (days)', '达到稳固的复习间隔（天）', 1, 180)
    rows = section('Template', '模板')
    row('Practice prompt', '练习提示词', setting => {
      setting.settingEl.addClass('cp-template')
      setting.addTextArea(input => {
        const activeTemplate = () => promptTemplate(s, t)
        input.setValue(activeTemplate())
        input.inputEl.id = crypto.randomUUID()
        input.inputEl.rows = 3
        const tools = setting.controlEl.createDiv({ cls: 'cp-template-tools' })
        const preview = setting.controlEl.createEl('pre', { cls: 'cp-template-preview', attr: { id: crypto.randomUUID() } })
        preview.hidden = true
        let edited = false
        const updatePreview = () => {
          // A textarea normalizes line endings in saved templates.
          const template = edited ? input.getValue() : activeTemplate()
          preview.setText(previewPrompt(s.folder, this.plugin.day(), template))
        }
        const expand = tools.createEl('button', {
          text: t('Expand editor', '展开编辑'), attr: { 'aria-expanded': 'false', 'aria-controls': input.inputEl.id },
        })
        expand.onclick = () => {
          const expanded = input.inputEl.rows === 3
          input.inputEl.rows = expanded ? 10 : 3
          expand.setAttribute('aria-expanded', String(expanded))
          expand.setText(expanded ? t('Collapse editor','收起编辑') : t('Expand editor','展开编辑'))
        }
        const show = tools.createEl('button', {
          text: t('Preview sample', '示例预览'), attr: { 'aria-expanded': 'false', 'aria-controls': preview.id },
        })
        show.onclick = () => {
          preview.hidden = !preview.hidden
          show.setAttribute('aria-expanded', String(!preview.hidden))
          updatePreview()
        }
        input.inputEl.addEventListener('input', event => {
          edited = event.isTrusted
          if (!preview.hidden) updatePreview()
        })
        tools.createEl('button', {text:t('Restore default','恢复默认模板')}).onclick = () => {
          s.practiceOverride = defaultSettings.practiceOverride
          input.setValue(activeTemplate())
          input.inputEl.dispatchEvent(new Event('input', {bubbles:true}))
          save()
        }
        input.inputEl.onblur = () => {
          const value = input.getValue()
          if (!edited) return
          if (!value.trim()) { issue(input.inputEl, t('Enter a template.', '请填写模板。'), activeTemplate()); return }
          edited = false
          s.practiceOverride = value
          save()
        }
      })
    }, '{{title}} · {{id}} · {{path}} · {{url}} · {{date}}')
    rows = section('Advanced · note property mappings', '高级 · 笔记属性映射')
    for (const field of fieldNames) row(field, field, setting => setting.addText(input => {
      input.setValue(s.fields[field])
      input.inputEl.onblur = () => {
        const value = input.getValue().trim()
        this.plugin.run(async () => {
          try {
            const valid = await this.plugin.saveFieldMapping(field, value)
            if (!valid && input.inputEl.isConnected && input.getValue().trim() === value)
              issue(input.inputEl, t('Use a distinct property name for each field.', '每个字段需要单独的有效属性名。'), s.fields[field])
          } catch (error) {
            if (input.getValue().trim() === value) input.setValue(s.fields[field])
            throw error
          }
        })
      }
    }))
    return sections
  }
}

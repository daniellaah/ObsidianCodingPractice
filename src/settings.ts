import { LISTS } from './problem-lists'
import { Modal, Notice, PluginSettingTab, Setting, normalizePath, type ButtonComponent, type SettingDefinitionRender } from 'obsidian'
import { defaultSettings, fieldNames, promptTemplate, queueRules, sameRules, validFields, type Settings } from './config'
import { practicePrompt } from './notes'
import type { Translate } from './strings'
import type CodingPlugin from './main'
import { addDays, type Limits } from './model'

export function previewPrompt(folder: string, date: string, template: string, t: Translate) {
  return practicePrompt({ title: 'Two Sum', number: 1, id: 'leetcode:1', path: folder + '/Two Sum.md',
    url: 'https://leetcode.com/problems/two-sum/' }, date, template, t)
}

class SaveRulesModal extends Modal {
  private unsubscribe?: () => void

  constructor(private plugin: CodingPlugin, private rules: Limits, private saved: () => void) {
    super(plugin.app)
  }

  override onOpen() {
    const { t } = this.plugin
    this.modalEl.addClass('cp-ui', 'cp-rules-modal')
    this.setTitle(t('Save daily queue rules', '保存每日出题规则'))
    const hint = this.contentEl.createEl('p')
    const impact = this.contentEl.createEl('p', { attr: { 'aria-live': 'polite' } })
    const actions = this.contentEl.createDiv({ cls: 'modal-button-container' })
    const tomorrow = actions.createEl('button', { cls: 'mod-cta', text: t('Apply tomorrow', '明天生效') })
    const now = actions.createEl('button', { text: t('Apply now', '立即生效') })
    const cancel = actions.createEl('button', { text: t('Cancel', '取消') })
    let preview: ReturnType<CodingPlugin['previewRules']>, previewDay: string, saving = false
    const refresh = () => {
      preview = this.plugin.previewRules(this.rules)
      previewDay = this.plugin.day()
      const from = addDays(previewDay, 1)
      hint.setText(t('Apply on ' + from + ' to keep today’s plan.', '选择明天生效，将从 ' + from + ' 开始使用新规则。'))
      now.disabled = saving || !preview
      if (!preview) {
        impact.setText(t('Loading the queue preview…', '正在读取待练队列…'))
        return
      }
      const { removed, added, clearsOrder } = preview
      impact.setText(t('Applying now would remove ' + removed + ' and add ' + added + ' to the remaining queue. ',
        '立即生效将从当前待练队列移出 ' + removed + ' 道，加入 ' + added + ' 道。')
        + (clearsOrder ? t('Your manual order will be cleared.', '今天的手动排序会被清除。')
          : t('There is no manual order to clear.', '当前没有要清除的手动排序。')))
    }
    refresh()
    // Keep a displayed preview until confirmed. If it expires, the user sees the new impact before retrying.
    this.unsubscribe = this.plugin.subscribeQueue(() => { if (!preview && !saving) refresh() })
    const submit = async (when: 'now' | 'tomorrow') => {
      if (saving) return
      saving = true
      tomorrow.disabled = now.disabled = cancel.disabled = true
      try {
        if (!await this.plugin.saveRules(this.rules, when, previewDay, preview)) {
          new Notice(t('The queue changed. Review the updated preview.', '队列已变化，请查看更新后的预览。'))
          return
        }
        this.close()
        this.saved()
      } finally {
        saving = false
        tomorrow.disabled = cancel.disabled = false
        if (this.contentEl.isConnected) refresh()
      }
    }
    tomorrow.onclick = () => this.plugin.run(() => submit('tomorrow'))
    now.onclick = () => this.plugin.run(() => submit('now'))
    cancel.onclick = () => this.close()
    tomorrow.focus()
  }

  override onClose() {
    this.unsubscribe?.()
    this.contentEl.empty()
  }
}

type SettingRow = Omit<SettingDefinitionRender, 'render' | 'visible' | 'desc'> & {
  render: (setting: Setting) => void
  visible?: () => boolean
  desc?: string
}
type SettingsPage = { type: 'page'; name: string; items: SettingRow[] }

export class PracticeSettings extends PluginSettingTab {
  constructor(private plugin: CodingPlugin) { super(plugin.app, plugin) }

  private draft?: Limits
  override hide() { this.draft = undefined; this.legacyVisibility.clear() }

  private refreshSettings() {
    if (typeof this.update === 'function') this.update()
    else this.display()
  }

  // Before Obsidian 1.13 the host calls display() directly.
  override display() {
    const root = this.containerEl
    root.empty()
    this.legacyVisibility.clear()
    const draw = (parent: HTMLElement, def: SettingRow) => {
      const setting = new Setting(parent).setName(def.name)
      if (def.desc) setting.setDesc(def.desc)
      def.render(setting)
      if (def.visible) {
        this.legacyVisibility.set(setting, def.visible)
        setting.settingEl.toggle(def.visible())
      }
    }
    for (const def of this.getSettingDefinitions()) {
      if ('items' in def) {
        const details = root.createEl('details', { cls: 'cp-advanced-settings' })
        details.createEl('summary', { text: def.name })
        def.items.forEach(item => draw(details, item))
      } else draw(root, def)
    }
  }

  private legacyVisibility = new Map<Setting, () => boolean>()
  private refreshVisibility() {
    if (typeof this.refreshDomState === 'function') this.refreshDomState()
    else for (const [setting, visible] of this.legacyVisibility) setting.settingEl.toggle(visible())
  }

  override getSettingDefinitions(): (SettingRow | SettingsPage)[] {
    const { config: s, t } = this.plugin
    const save = (index = false, rebuild = false) => this.plugin.run(() => this.plugin.settingsChanged(index, rebuild))
    const definitions: (SettingRow | SettingsPage)[] = []
    const define = (name: string, draw: (setting: Setting) => void, desc?: string, visible?: () => boolean): SettingRow => ({
      name, desc, visible, render: setting => {
        this.containerEl.addClass('cp-settings')
        setting.settingEl.addClass('cp-setting-row')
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
    const row = (en: string, zh: string, draw: (setting: Setting) => void, desc?: string, visible?: () => boolean) =>
      definitions.push(define(t(en, zh), draw, desc, visible))
    const heading = (en: string, zh: string, desc?: string) => row(en, zh, setting => setting.setHeading(), desc)
    const issue = (input: HTMLInputElement | HTMLTextAreaElement, message: string, saved: string) => {
      const setting = input.closest('.setting-item')!
      if (setting.querySelector('.cp-field-error')) return
      const hint = setting.createDiv({ cls: 'cp-field-error' })
      const text = hint.createSpan({text: message, attr: {role: 'alert', id: crypto.randomUUID()}})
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
    heading('General', '通用')
    row('Problem folder', '题库目录', folderRow => folderRow.setClass('cp-folder-setting').addText(input => {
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
    heading('Daily queue rules', '每日出题规则', scheduled
      ? t('Editing the rules scheduled for ' + scheduled.from + '.', '正在编辑将于 ' + scheduled.from + ' 生效的规则。')
      : t('Edit the rules together, then save. Changes apply tomorrow by default.', '改完后统一保存，默认明天生效。'))
    let saveButton: ButtonComponent | undefined
    const invalid = new Set<string>()
    const updateSave = () => {
      this.draft = draft
      saveButton?.setDisabled(invalid.size > 0 || (!scheduled && sameRules(draft, baseline)))
    }
    const numeric = (key: 'reviewLimit' | 'newLimit' | 'stableDays', en: string, zh: string, min: number, max: number) =>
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
      }))
    const policy = <K extends 'practiceScope' | 'selectionMode' | 'newPolicy' | 'reviewPolicy' | 'mixPolicy'>(key: K, en: string, zh: string,
      desc: string, options: Record<Limits[K], string>, visible?: () => boolean) =>
      row(en, zh, setting => setting.addDropdown(d => d.addOptions(options).setValue(draft[key]).onChange(value => {
        draft[key] = value as Limits[K]
        updateSave()
        this.refreshVisibility()
      })), desc, visible)
    policy('practiceScope', 'Daily practice scope', '每日练习范围',
      t('Choose the list for automatic picks and queue suggestions.', '自动出题和队列中的选题建议都使用此题库。'), {
        all: t('All', '全部'), blind75: LISTS.blind75, neetcode150: LISTS.neetcode150, neetcode250: LISTS.neetcode250,
      })
    const separatePolicies = () => draft.selectionMode === 'separate'
    policy('selectionMode', 'Selection mode', '选题模式',
      t('Daily Pattern rotation reserves the oldest due review, then spreads reviews and new problems across patterns.',
        '每日 Pattern 轮换先预留到期最久的复习题，再让其余复习和新题尽量覆盖不同 Pattern。'), {
        separate: t('Separate review and new policies', '分别设置复习和新题'), pattern: t('Daily Pattern rotation', '每日 Pattern 轮换'),
      })
    numeric('newLimit', 'Daily new problem limit', '每日新题上限', 0, 10000)
    policy('newPolicy', 'Choose new problems', '新题选取方式',
      t('Among unrated problems. Rotation starts with the least recently practiced groups.',
        '从未评级的题目中选取。轮换时，优先选从未练过或最久未练的分组。'), {
        subpattern: t('Rotate sub-patterns', '按 Sub-pattern 轮换'), pattern: t('Rotate patterns', '按 Pattern 轮换'),
        library: t('Library order', '按题库顺序'), difficulty: t('Easiest first', '按难度从易到难'),
      }, separatePolicies)
    numeric('reviewLimit', 'Daily review limit', '每日复习题上限', 0, 10000)
    policy('reviewPolicy', 'Choose review problems', '复习题选取方式',
      t('Only problems due today or overdue are eligible.', '从今天到期和已逾期的题目中选取。'), {
        overdue: t('Longest overdue first', '逾期最久优先'), weakest: t('Lowest last rating first', '上次评级最低优先'),
        oldest: t('Least recently practiced first', '最久未练优先'),
      }, separatePolicies)
    policy('mixPolicy', 'Queue order', '新旧题排列方式',
      t('When one group runs out, continue with the other.', '一类题用完后，继续练另一类的剩余题目。'), {
        'reviews-first': t('Reviews first', '先复习后新题'), 'new-first': t('New problems first', '先新题后复习'),
        interleave: t('Interleave', '按比例穿插'),
      })
    row('Reviews before each new problem', '每道新题前的复习题数', setting => setting.addDropdown(d => {
      for (let n = 1; n <= 10; n++) d.addOption(String(n), String(n))
      d.setValue(String(draft.reviewsPerNew)).onChange(value => { draft.reviewsPerNew = Number(value); updateSave() })
    }), undefined, () => draft.mixPolicy === 'interleave')
    row('Save daily rules', '保存每日规则', setting => setting.addButton(button => {
      saveButton = button.setButtonText(t('Save rules', '保存规则')).setCta().onClick(() => {
        if (invalid.size) return
        new SaveRulesModal(this.plugin, { ...draft }, () => {
          this.draft = undefined
          this.refreshSettings()
          const next = this.plugin.scheduledRules
          new Notice(next ? t('Rules saved for ' + next.from, '规则已保存，将于 ' + next.from + ' 生效')
            : t('Daily rules saved', '每日规则已保存'))
        }).open()
      })
      updateSave()
    }))
    heading('Review status', '复习状态')
    numeric('stableDays', 'Stable after this review interval (days)', '达到稳固的复习间隔（天）', 1, 180)
    heading('Template', '模板')
    row('Practice prompt', '练习提示词', setting => {
      setting.settingEl.addClass('cp-template')
      setting.addTextArea(input => {
        const activeTemplate = () => promptTemplate(s, t)
        input.setValue(activeTemplate())
        const tools = setting.settingEl.createDiv({cls:'cp-template-tools'})
        const preview = setting.settingEl.createEl('pre', {cls:'cp-template-preview'})
        preview.hidden = true
        const updatePreview = () => {
          preview.setText(previewPrompt(s.folder, this.plugin.day(), input.getValue(), t))
        }
        const expand = tools.createEl('button', {text:t('Expand editor','展开编辑'), attr:{'aria-expanded':'false'}})
        expand.onclick = () => {
          const expanded = input.inputEl.classList.toggle('is-expanded')
          expand.setAttribute('aria-expanded', String(expanded))
          expand.setText(expanded ? t('Collapse editor','收起编辑') : t('Expand editor','展开编辑'))
        }
        const show = tools.createEl('button', {text:t('Preview sample','示例预览'), attr:{'aria-expanded':'false'}})
        show.onclick = () => {
          preview.hidden = !preview.hidden
          show.setAttribute('aria-expanded', String(!preview.hidden))
          updatePreview()
        }
        let edited = false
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
    const mappings = fieldNames.map(field => define(field, setting => setting.setClass('cp-property-mapping').addText(input => {
      input.setValue(s.fields[field])
      input.inputEl.onblur = () => {
        const value = input.getValue().trim()
        if (value === s.fields[field]) return
        const fields = { ...s.fields, [field]: value }
        if (!validFields(fields)) {
          issue(input.inputEl, t('Use a distinct property name for each field.', '每个字段需要单独的有效属性名。'), s.fields[field])
          return
        }
        s.fields = fields
        save(true)
      }
    })))
    definitions.push({ type: 'page', name: t('Advanced · note property mappings', '高级 · 笔记属性映射'), items: mappings })
    return definitions
  }
}

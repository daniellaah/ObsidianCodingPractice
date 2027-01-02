import { Modal } from 'obsidian'
import { createRoot, type Root } from 'react-dom/client'
import { useState, type ReactNode } from 'react'
import type CodingPlugin from '../main'
import { applyNotes, defaultDirectory, previewNotes, type Preview } from '../patterns/generate'
import type { Grouping } from '../patterns/groups'
import type { Change } from '../patterns/pages'
import { Button, Input } from './controls'

export class PatternDialog extends Modal {
  private root?: Root
  constructor(plugin: CodingPlugin, private title: string, private contents: (close: () => void) => ReactNode) {
    super(plugin.app)
  }
  override onOpen() {
    this.setTitle(this.title)
    this.modalEl.addClass('cp-ui', 'cp-pattern-dialog')
    this.root = createRoot(this.contentEl)
    this.root.render(this.contents(() => this.close()))
  }
  override onClose() { this.root?.unmount(); this.root = undefined }
}

export function Changes({ changes }: { changes: Change[] }) {
  return <div className="cp-pattern-diff">
    {changes.map(({ path, before, after }) => {
      const lines = (s: string | null) => s?.split(/\r?\n/) ?? []
      const old = lines(before), next = lines(after)
      let start = 0, end = 0
      while (start < old.length && old[start] === next[start]) start++
      while (end + start < Math.min(old.length,next.length) && old.at(-1-end) === next.at(-1-end)) end++
      return <details key={path}><summary>{before === null ? 'Create' : after === null ? 'Remove' : 'Update'} · {path}</summary>
        <pre>{old.slice(start,old.length-end).map(l => '− ' + l + '\n').join('')}
          {next.slice(start,next.length-end).map(l => '+ ' + l + '\n').join('')}</pre>
      </details>
    })}
  </div>
}

export function generateDialog(plugin: CodingPlugin, mode?: Grouping, refresh?: () => void) {
  new PatternDialog(plugin, 'Generate or update pattern notes', close =>
    <Generator plugin={plugin} initial={mode} close={close} refresh={refresh}/>).open()
}

function Generator({ plugin, initial, close, refresh }: {
  plugin: CodingPlugin; initial?: Grouping; close: () => void; refresh?: () => void
}) {
  const [folder] = useState(plugin.folder)
  const [dir, setDir] = useState(plugin.patternLocation?.dir ?? defaultDirectory(folder))
  const [mode, setMode] = useState<Grouping>(initial ?? plugin.patternLocation?.mode ?? 'interview')
  const [preview, setPreview] = useState<Preview>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [result, setResult] = useState('')
  async function submit(apply: boolean) {
    if (busy) return
    setBusy(true); setMessage('')
    try {
      if (folder !== plugin.folder) throw Error('Library changed. Reopen this dialog.')
      if (apply && preview) {
        await applyNotes(plugin, preview)
        setResult(preview.changes[0].path)
        refresh?.()
        setMessage('Updated ' + preview.changes.length + ' page(s).')
        setPreview(undefined)
      } else setPreview(await previewNotes(plugin, dir, mode))
    } catch (error) { setMessage(String(error)); setPreview(undefined) }
    finally { setBusy(false) }
  }
  return <div className="cp-pattern-form">
    {!result && <>
      <label>Destination<Input disabled={busy || !!plugin.patternLocation} value={dir} onChange={e => { setDir(e.target.value); setPreview(undefined) }}/></label>
      <label>Grouping<select disabled={busy} value={mode} onChange={e => { setMode(e.target.value as Grouping); setPreview(undefined) }}>
        <option value="interview">Interview groups</option><option value="notes">Note classifications</option>
      </select></label>
    </>}
    <div role="status">{busy ? 'Checking pattern notes…' : message}</div>
    {preview && <>
      <p role="status">{preview.changes.length ? preview.changes.length + ' page(s) will change. Review the edits before applying.' : 'Up to date.'}</p>
      {preview.warnings.map(w => <small key={w}>{w}</small>)}
      <Changes changes={preview.changes}/>
    </>}
    <div className="cp-form-actions">
      <Button disabled={busy} onClick={close}>{result ? 'Close' : 'Cancel'}</Button>
      {result ? <Button onClick={() => { close(); plugin.run(() => plugin.openNote({path:result})) }}>Open note</Button> :
        <Button disabled={busy} variant="default" onClick={() => void submit(!!preview?.changes.length)}>
          {preview?.changes.length ? 'Apply changes' : 'Preview changes'}
        </Button>}
    </div>
  </div>
}

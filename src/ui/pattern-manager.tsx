import { useEffect, useState } from 'react'
import type CodingPlugin from '../main'
import { applyManagement, inventory, managePreview, type Management, type Operation } from '../patterns/manage'
import { Changes, PatternDialog } from './pattern-dialog'
import { Button, Input } from './controls'

export function openManager(plugin: CodingPlugin, selected?: string, select?: (name:string)=>void) {
  new PatternDialog(plugin,'Manage patterns and sub-patterns',close =>
    <Manager plugin={plugin} selected={selected} select={select} close={close}/>).open()
}

type Action = 'new-parent' | 'new-child' | 'rename-parent' | 'rename-child' | 'undo'
function Manager({ plugin, selected, select, close }: {
  plugin: CodingPlugin; selected?: string; select?: (name:string)=>void; close:()=>void
}) {
  const [folder] = useState(plugin.folder)
  const [info, setInfo] = useState<Awaited<ReturnType<typeof inventory>>>()
  const [action, setAction] = useState<Action>(selected ? 'rename-parent' : 'new-parent')
  const [pattern, setPattern] = useState('')
  const [section, setSection] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<Management>()
  const [done, setDone] = useState(false)
  useEffect(() => {
    void inventory(plugin).then(data => {
      setInfo(data)
      setPattern((data.defs.find(d=>d.name===selected) ?? data.defs[0])?.id ?? '')
    }).catch(e=>setError(String(e)))
  }, [plugin,selected])
  const parent = info?.defs.find(d => d.id === pattern)
  const child = parent?.children.find(c => c.id === section) ?? parent?.children[0]
  const undo = action === 'undo'
  const ready = undo || (!!name.trim() && (action === 'new-parent' || !!parent) && (action !== 'rename-child' || !!child))

  async function submit() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (folder !== plugin.folder) throw Error('Library changed. Reopen the manager.')
      if (preview) {
        await applyManagement(plugin, preview)
        if (preview.selected) select?.(preview.selected)
        setDone(true)
      } else {
        const op: Operation = undo ? {kind:'undo'} : {
          kind:action.startsWith('new') ? 'create' : 'rename', name:name.trim(),
          parent:action === 'new-parent' ? undefined : parent?.id,
          child:action === 'rename-child' ? child?.id : undefined,
        }
        setPreview(await managePreview(plugin,op))
      }
    } catch (e) { setPreview(undefined); setError(String(e)) }
    finally { setBusy(false) }
  }
  function reset() { setPreview(undefined); setError('') }
  if (done) return <div className="cp-pattern-form">
    <p role="status">{undo ? 'Restored the previous files.' : 'Saved classification changes.'}</p>
    <Button onClick={close}>Close</Button>
  </div>
  return <div className="cp-pattern-form">
    <label>Action<select disabled={busy} value={action} onChange={e=>{ setAction(e.target.value as Action); reset() }}>
      <option value="new-parent">Create pattern</option><option value="new-child">Create sub-pattern</option>
      <option value="rename-parent">Rename pattern</option><option value="rename-child">Rename sub-pattern</option>
      <option value="undo">Undo last classification change</option>
    </select></label>
    {!undo && <>
      {!info && !error && <div role="status">Reading classifications…</div>}
      {action !== 'new-parent' && <label>Pattern<select disabled={busy} value={pattern}
        onChange={e=>{ setPattern(e.target.value); setSection(''); reset() }}>
        {info?.defs.map(d=><option value={d.id} key={d.id}>{d.name}</option>)}
      </select></label>}
      {action === 'rename-child' && <label>Sub-pattern<select disabled={busy} value={child?.id ?? ''}
        onChange={e=>{ setSection(e.target.value); reset() }}>
        {parent?.children.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}
      </select></label>}
      <label>New name<Input value={name} disabled={busy} onChange={e=>{ setName(e.target.value); reset() }}/></label>
    </>}
    {error && <p role="alert">{error}</p>}
    {busy && <div role="status">Checking files…</div>}
    {preview && <>
      <div role="status">{preview.changes.length} file(s) will change. {preview.warnings.join(' ')}</div>
      {!undo && <small>The last recovery copy in {preview.dir} will be replaced. It contains the full contents of the affected files.</small>}
      <Changes changes={preview.changes}/>
    </>}
    <div className="cp-form-actions"><Button disabled={busy} onClick={close}>Cancel</Button>
      <Button variant="default" disabled={busy || !ready} onClick={()=>void submit()}>{preview ? 'Apply changes' : 'Preview changes'}</Button>
    </div>
  </div>
}

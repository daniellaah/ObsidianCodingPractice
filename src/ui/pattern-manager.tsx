import { useEffect, useState } from 'react'
import type CodingPlugin from '../main'
import { applyManagement, inventory, managePreview, type Management, type Operation } from '../patterns/manage'
import { Changes, PatternDialog } from './pattern-dialog'
import { Button, Input } from './controls'

export function openManager(plugin: CodingPlugin, selected?: string, select?: (name:string)=>void) {
  new PatternDialog(plugin,'Manage patterns and sub-patterns',close =>
    <Manager plugin={plugin} selected={selected} select={select} close={close}/>).open()
}

type Action = 'new-parent' | 'new-child' | 'rename-parent' | 'rename-child' | 'move' | 'merge-parent' | 'merge-child' | 'delete-parent' | 'delete-child' | 'split' | 'undo'
function Manager({ plugin, selected, select, close }: {
  plugin: CodingPlugin; selected?: string; select?: (name:string)=>void; close:()=>void
}) {
  const [folder] = useState(plugin.folder)
  const [info, setInfo] = useState<Awaited<ReturnType<typeof inventory>>>()
  const [action, setAction] = useState<Action>(selected ? 'rename-parent' : 'new-parent')
  const [pattern, setPattern] = useState('')
  const [section, setSection] = useState('')
  const [destination, setDestination] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [query, search] = useState('')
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
  const needsChild = action.endsWith('-child') && action !== 'new-child' || action === 'split' || action === 'move'
  const needsName = action.startsWith('new') || action.startsWith('rename') || action === 'split'
  const targets = action === 'merge-child' ? parent?.children.filter(c=>c!==child)
    : action === 'move' || action === 'merge-parent' ? info?.defs.filter(d=>d!==parent) : undefined
  const target = targets?.find(t=>t.id === destination) ?? targets?.[0]
  const members = info?.groups.find(g=>g.name===parent?.name)?.sections.find(s=>s.name===child?.name)?.problems ?? []
  const choices = action === 'split' ? members : info?.problems ?? []
  const words = query.trim().toLowerCase().replace(/^#(?=\d)/, '').split(/\s+/)
  const filtered = choices.filter(p=>words.every(word=>(p.number + ' ' + p.title.toLowerCase()).includes(word)))
  const ready = undo || (!!info && (!needsName || !!name.trim()) && (action === 'new-parent' || !!parent)
    && (!needsChild || !!child) && (!targets || !!target) && (action !== 'split' || (picked.length>0 && picked.length<members.length)))

  function operation(): Operation {
    if (undo) return {kind:'undo'}
    const parentId = parent?.id ?? '', childId = child?.id ?? ''
    const to = target?.id ?? ''
    if (action === 'move') return {kind:'move',parent:parentId,child:childId,target:to}
    if (action === 'split') return {kind:'split',parent:parentId,child:childId,name:name.trim(),problems:picked}
    if (action.startsWith('merge')) return {kind:'merge',parent:parentId,child:needsChild ? childId : undefined,target:to}
    if (action.startsWith('delete')) return {kind:'delete',parent:parentId,child:needsChild ? childId : undefined}
    return { kind:action.startsWith('new') ? 'create' : 'rename', name:name.trim(),
      problems:action === 'new-child' ? picked : undefined,
      parent:action === 'new-parent' ? undefined : parentId, child:needsChild ? childId : undefined }
  }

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
        setPreview(await managePreview(plugin,operation()))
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
    <label>Action<select disabled={busy} value={action} onChange={e=>{ setAction(e.target.value as Action); search(''); setPicked([]); setDestination(''); reset() }}>
      <option value="new-parent">Create pattern</option><option value="new-child">Create sub-pattern</option>
      <option value="rename-parent">Rename pattern</option><option value="rename-child">Rename sub-pattern</option>
      <option value="move">Move sub-pattern</option><option value="merge-parent">Merge patterns</option>
      <option value="merge-child">Merge sub-patterns</option><option value="split">Split sub-pattern</option>
      <option value="delete-parent">Delete unused pattern</option><option value="delete-child">Delete unused sub-pattern</option>
      <option value="undo">Undo last classification change</option>
    </select></label>
    {!undo && <>
      {!info && !error && <div role="status">Reading classifications…</div>}
      {action !== 'new-parent' && <label>Pattern<select disabled={busy} value={pattern}
        onChange={e=>{ setPattern(e.target.value); setPicked([]); setSection(''); reset() }}>
        {info?.defs.map(d=><option value={d.id} key={d.id}>{d.name}</option>)}
      </select></label>}
      {needsChild && <label>Sub-pattern<select disabled={busy} value={child?.id ?? ''}
        onChange={e=>{ setSection(e.target.value); setPicked([]); reset() }}>
        {parent?.children.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}
      </select></label>}
      {targets && <label>Destination<select disabled={busy} value={target?.id ?? ''} onChange={e=>{ setDestination(e.target.value); reset() }}>
        {targets.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}
      </select></label>}
      {targets && !targets.length && <small>Create a different destination first.</small>}
      {needsName && <label>New name<Input value={name} disabled={busy} onChange={e=>{ setName(e.target.value); reset() }}/></label>}
      {(action === 'split' || action === 'new-child') && <>
        <label>{action === 'split' ? 'Move selected problems' : 'Add problems (optional)'}
          <Input type="search" placeholder="Search by title or number" value={query} disabled={busy}
            onChange={e=>search(e.target.value)} onKeyDown={e=>{ if (e.key==='Escape' && query) { e.stopPropagation(); search('') } }}/>
        </label>
        <div className="cp-pattern-heading"><small role="status">{picked.length} selected · {filtered.length} results</small>
          {!!picked.length && <Button variant="ghost" disabled={busy} onClick={()=>{ setPicked([]); reset() }}>Clear selection</Button>}
        </div>
        <div className="cp-pattern-options" role="group" aria-label="Choose problems">
          {filtered.map(p=><label key={p.id} className="cp-pattern-choice">
            <input type="checkbox" disabled={busy} checked={picked.includes(p.id)}
              onChange={e=>{setPicked(e.target.checked ? [...picked,p.id] : picked.filter(id=>id!==p.id));reset()}}/>
            {p.number}. {p.title}
          </label>)}
          {!filtered.length && <small>No matching problems.</small>}
        </div>
        <small>{action === 'split' ? 'Leave at least one problem in the original section. Its summary will stay there.'
          : 'Selected problems keep all existing classifications.'}</small>
      </>}
      {action.startsWith('delete') && <small>Only empty custom items without references or personal notes can be deleted.</small>}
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

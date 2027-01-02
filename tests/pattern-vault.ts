import type CodingPlugin from '../src/main'
import { defaultSettings } from '../src/config'
import { algorithmCatalog } from '../src/interview'
import { parseProblem } from '../src/model'
import { noteText } from '../src/notes'

export const dir = 'Coding/Patterns'
export function sample(numbers?: number[]) {
  const folder = 'Coding/Problems'
  const files = new Map<string, string>()
  const problems = algorithmCatalog.filter(row => !numbers || numbers.includes(Number(row.problem_id.split(':')[1]))).map(row => {
    const path = folder + '/LeetCode/' + row.problem_id.slice(9) + '.md'
    const problem = parseProblem(path, row)
    if (typeof problem === 'string') throw Error(problem)
    files.set(path,noteText({...problem,url:row.source}))
    return problem
  })
  const file = (path: string) => files.has(path) ? { path, parent:{path:path.split('/').slice(0,-1).join('/')} } : null
  const vault = {
    getFileByPath: file, getAbstractFileByPath: file,
    getAllLoadedFiles: () => [...files.keys()].map(file),
    getMarkdownFiles: () => [...files.keys()].filter(path=>path.endsWith('.md')).map(file),
    read: async (f:{path:string}) => files.get(f.path)!,
    getFolderByPath: () => null, createFolder: async () => {},
    create: async (path:string, text:string) => { if (files.has(path)) throw Error('Exists'); files.set(path,text) },
    process: async (f:{path:string}, callback:(text:string)=>string) => files.set(f.path,callback(files.get(f.path)!)),
  }
  const plugin = { ready:true, folder, config:{...defaultSettings,folder}, app:{vault, fileManager:{trashFile: async (file:{path:string}) => files.delete(file.path)},
      metadataCache:{ getFileCache:()=>({}), getFirstLinkpathDest: (target:string) => file(target+'.md') }}, identities:{conflicts:()=>new Map()},
    problems:()=>problems, rememberPatterns: async () => {}, refreshPatterns: async () => {} } as unknown as CodingPlugin
  return { files, plugin, problems, vault }
}

import esbuild from 'esbuild'
import { copyFile, readFile, readdir, writeFile } from 'node:fs/promises'

const build = await esbuild.build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'cjs',
  target: 'es2022',
  platform: 'browser',
  external: ['obsidian', 'electron', '@codemirror/*', '@lezer/*'],
  // Use one renderer for our components and their React-compatible dependencies.
  alias: {
    'react': 'preact/compat',
    'react-dom': 'preact/compat',
    'react/jsx-runtime': 'preact/jsx-runtime',
    'react-dom/client': 'preact/compat/client',
  },
  define: { 'process.env.NODE_ENV': '"production"' },
  minify: true,
  outfile: 'main.js',
  metafile: true,
  write: false,
})

// The desktop installer downloads main.js on its own, so ship licenses in that file.
const notices = [await readFile('LICENSE', 'utf8'), await readFile('catalog/NEETCODE-LICENSE', 'utf8')]
const bundled = new Set()
for (const [input, usage] of Object.entries(build.metafile.outputs['main.js'].inputs)) {
  if (!usage.bytesInOutput || !input.startsWith('node_modules/')) continue
  const root = input.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/)[0]
  bundled.add(root)
}
if (bundled.has('node_modules/react-dom')) throw Error('Unexpected second DOM renderer in the release bundle')
for (const root of [...bundled].sort()) {
  const pkg = JSON.parse(await readFile(root + '/package.json', 'utf8'))
  const files = (await readdir(root)).filter(f => /^(license|licence|copying|notice)(?:$|[.-])/i.test(f)).sort()
  if (!files.length) throw Error('Review missing license for ' + pkg.name)
  notices.push(pkg.name + '@' + pkg.version)
  for (const file of files) notices.push(await readFile(root + '/' + file, 'utf8'))
}
const footer = notices.join('\n\n').split(/\r?\n/).map(line => '// ' + line).join('\n')
await writeFile('main.js', build.outputFiles[0].text + '\n' + footer + '\n')
await copyFile('src/plugin.css', 'styles.css')
console.log('Built main.js with notices for ' + bundled.size + ' bundled packages.')

// Copy only plugin distribution files; data.json belongs to the vault.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import project from './package.json' with { type: 'json' }

const [vault, configDir = project.config.obsidianConfigDir] = process.argv.slice(2)
if (!vault || !configDir || ['.', '..'].includes(configDir) || /[/\\:\r\n]/.test(configDir)
  || !statSync(join(vault, configDir), { throwIfNoEntry: false })?.isDirectory()) {
  console.error('Usage: node deploy.mjs <vault path> [existing configuration folder name]')
  process.exit(1)
}
const pluginDir = configDir + '/plugins/coding-practice'
const target = join(vault, pluginDir)
mkdirSync(target, { recursive: true })
for (const name of ['main.js', 'manifest.json', 'styles.css']) copyFileSync(name, join(target, name))

const state = pluginDir + '/data.json'
const ignored = () => spawnSync('git', ['-C', vault, 'check-ignore', '--no-index', '-q', '--', state]).status === 0
if (ignored()) {
  const ignoreFile = join(vault, '.gitignore')
  const existing = existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : ''
  const eol = existing.includes('\r\n') ? '\r\n' : '\n'
  const exception = '!/' + state.replace(/[[\]*?]/g, '\\$&')
  if (!existing.split(/\r?\n/).includes(exception)) {
    appendFileSync(ignoreFile, (existing && !existing.endsWith('\n') ? eol : '') + exception + eol)
  }
  if (ignored()) console.warn('Git also ignores a parent directory of ' + state + '. Review the vault ignore rules.')
}
process.stdout.write('Deployed to ' + target + '\n')

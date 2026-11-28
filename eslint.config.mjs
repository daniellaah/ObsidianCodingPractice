import obsidian from 'eslint-plugin-obsidianmd'
import tseslint from 'typescript-eslint'

export default [{
  files: ['src/**/*.{ts,tsx}'],
  languageOptions: { parser: tseslint.parser, parserOptions: { projectService: true } },
  plugins: { obsidianmd: obsidian },
  rules: {
    'obsidianmd/no-unsupported-api': 'error',
    'obsidianmd/commands/no-default-hotkeys': 'error',
    'obsidianmd/commands/no-plugin-id-in-command-id': 'error',
    'obsidianmd/hardcoded-config-path': 'error',
    'obsidianmd/no-forbidden-elements': 'error',
    'obsidianmd/no-static-styles-assignment': 'error',
  },
}]

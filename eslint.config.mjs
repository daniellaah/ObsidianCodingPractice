import obsidian from 'eslint-plugin-obsidianmd'

export default [
  { ignores: ['main.js'] },
  { languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } } },
  ...obsidian.configs.recommended,
]

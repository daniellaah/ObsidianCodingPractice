import obsidian from 'eslint-plugin-obsidianmd'

export default [
  { languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } } },
  ...obsidian.configs.recommended,
]

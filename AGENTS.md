# Coding Practice development

For interactive plugin changes, preserve the original checkout's local `codingpractice.vaultPath` before switching checkouts. Prefer a development vault. Build with `npm run build` (included in `npm run verify`). After explicit deployment authorization, for a merged plugin change, fetch the target branch and build the exact merge commit in a clean checkout. Deploy from that checkout with `npm run deploy -- "$vaultPath"`; pass the custom configuration folder as the second argument when configured. Deployment replaces the installed plugin files and may update the vault's `.gitignore`. If the target is missing, ask for the intended vault.

After an authorized deployment, open the target vault if needed, run `obsidian vault="<target vault name or ID>" plugin:reload id=coding-practice` and confirm reload. If the CLI fails, re-enable Coding Practice under **Settings → Community plugins** and confirm its settings return. Report deployment and reload separately. For unattended group work, use disposable test vaults; get explicit maintainer authorization before deploying to a daily vault, publishing a release or pushing a version tag. [Release checklist](CONTRIBUTING.md#prepare-a-version-pr)

<!-- obsidian-plugin-workflow -->
Read and follow [the project group's workflow](docs/agent-workflow.md) before acting on assigned issues.
Repository: `daniellaah/ObsidianCodingPractice`. Plugin: `coding-practice`. Use Node 24.
Local verification: `npm run verify` and `git diff --exit-code -- styles.css`.
Required PR checks: verify (ubuntu-latest), verify (macos-latest), verify (windows-latest).
Upgrade acceptance: Exercise import, mapped practice_log, scheduling and settings in an empty vault and one with practice history.
Dispatch and recovery: [.orca/README.md](.orca/README.md).
<!-- /obsidian-plugin-workflow -->

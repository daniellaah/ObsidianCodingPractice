# Development guidelines

## Build and deploy

Developers can set a local deployment target with `git config --local codingpractice.vaultPath "/absolute/path/to/vault"`. Prefer a development vault. Deployment overwrites `main.js`, `manifest.json`, and `styles.css` in the installed plugin directory and may update the vault's `.gitignore` if Git ignores the plugin's `data.json`.

- After completing changes that affect the installed plugin, run `npm run build`. Skip the build and deployment for documentation-only changes.
- After merging a PR that affects the installed plugin, fetch the target branch and build the exact merge commit reported by GitHub. If the current checkout is at another commit or has local changes, use a clean temporary checkout for that build. Run the deployment from the checkout that produced the build, then reload the plugin in the configured vault using the steps below. Confirm the reload before reporting the post-merge deployment complete.
- After a successful build, read the target with `git config --local --get codingpractice.vaultPath`. If configured, deploy with `npm run deploy -- "$vaultPath"`, passing the returned path as one argument. If the vault uses a custom configuration folder, pass its name as the second argument, as described in [CONTRIBUTING.md](CONTRIBUTING.md). If the target is unset, skip deployment and ask which vault to use.
- After deployment succeeds, reload Coding Practice in that same vault. If Obsidian is closed, open the target vault first. Run `obsidian vault="<target vault name or ID>" plugin:reload id=coding-practice` and check the response.
- If the CLI cannot reload the plugin, open **Settings → Community plugins** in the target vault, toggle **Coding Practice** off and on, and confirm it reappears in the settings sidebar. If reloading still fails, report that deployment succeeded and explain what prevented the reload.

## Testing and Git

- Keep routine changes in the working tree. A local build, deployment, or commit alone does not require tests.
- When the user explicitly requests testing, run the tests they request.
- Before pushing, run the relevant tests and push only after they pass. When preparing a pull request, run `npm run verify` as described in [CONTRIBUTING.md](CONTRIBUTING.md). Reuse a passing result if it covers the required checks for the exact version being pushed.
- Commit or push only when the user explicitly requests that action for the current task. A commit-only request ends with the local commit. Each later commit or push requires a new request.

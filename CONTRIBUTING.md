# Contributing to Coding Practice

Use a short-lived branch and open a pull request against `main`. For ordinary contributions, small fixes can start directly with a PR. The Orca project group starts with an independently reviewed issue and follows the [group workflow](docs/agent-workflow.md). Open an issue for user reports or features that need discussion. Link an existing issue with `Closes #123` in the PR.

Use Node.js 24. Run `npm ci` and `npm run verify` locally. The PR checks run the same verification on Linux, macOS and Windows. The Linux job also attaches the three installable plugin files to the workflow run. Check that the generated stylesheet matches the committed file with `git diff --exit-code -- styles.css`. For group PRs, the project manager also verifies the independent review and local verification on the latest head before merging.

## Post-merge delivery

After merge, use the maintainer-provided local installer for template version `f9da64ffa86d5ab8a8e718690890958c45fc5e24`. The matching delivery program and its lock file are recorded in [this repository's delivery commit](https://github.com/daniellaah/ObsidianCodingPractice/commit/23f5f581e640d5ba676408fd45011ac83b14d541).

Run `host.py install-delivery <checkout> --primary <primary-checkout>` with a checkout of this repository's merged version as `<checkout>` and the registered primary checkout as `<primary-checkout>`. The installer installs `.orca/delivery.py` from the merged checkout and records the local Node 24 and npm paths for unattended delivery.

After each merge, the project manager assigns the merged PR to development in the original project group. Development runs the host-installed `delivery.py <primary-checkout> <PR-number>`. It fetches the target branch and fast-forwards a clean checkout on the correct branch. If local changes or divergent commits prevent sync, preserve them and report the reason. Documentation and workflow-only PRs finish after sync.

For a plugin change, obtain the maintainer's deployment authorization for that PR, confirm the target vault and plugin ID, and pass the group message reference with `--authorization`. Start within the project's night-idle window or the issue-specific start window. The delivery program builds the actual merge commit in a clean checkout with the Node 24 and npm selected at installation. It invokes this project's `npm run deploy` using the primary checkout's local `codingpractice.vaultPath` and optional `orca.vaultConfigDir`. Deployment replaces the installed plugin files and may update the vault's Git ignore rules. If newer plugin changes have landed, the project manager checks the intended version first.

The program checks the vault connected to the Obsidian CLI, confirms `plugin:reload` and checks for `coding-practice` in the community list from `plugins:enabled`. After a successful deployment and failed reload, retry the same command to resume at reload. Development reports the PR, merge SHA and outcomes for sync, deployment and reload in the original group. The project manager follows up on pending steps. Keep personal preferences, vault names, paths, notes and raw output on the host. Daily-vault deployment, release publication and pushing a version tag each require separate maintainer authorization.

## Prepare a version PR

1. Pick the next `x.y.z` version. Set it in `manifest.json` and run `npm version <version> --no-git-tag-version` to update the package and lockfile. Add the version and its minimum supported Obsidian version to `versions.json`.
2. Write `docs/releases/<version>.md` for users. Describe what changed and any action needed for existing vaults. The release workflow uses this file as the GitHub Release description.
3. For changes to import, ratings or migration, test the candidate in an empty vault and a copy of a vault with practice history. Check the imported count, note bodies, ratings and settings. Record what you tested in the PR.

## Publish and verify the update

1. After the version PR merges, obtain separate maintainer authorization for the tag push and release publication, then tag its merge commit with the exact manifest version. For example, use `git tag 0.6.2 <merged-commit>` followed by `git push origin 0.6.2`.
2. The release workflow verifies the tagged source on all three operating systems. It uploads the Linux build's `main.js`, `manifest.json` and `styles.css` to a draft GitHub Release, compares the attachment digests with the verified files and publishes the release. If a job is interrupted, retry it from the Actions run. An already published release is checked by digest.
3. Check the new version and automated review on the existing Obsidian community listing. Allow time for the desktop index to sync. In a test vault with the previous release installed and a rated problem, open **Settings → Community plugins**, check for updates and update Coding Practice. Confirm the installed version, reopen Coding Practice and check the problem's note body, rating history and queue settings. [Community listing](https://community.obsidian.md/plugins/coding-practice)

<!-- obsidian-plugin-workflow -->
Orca-managed changes follow [the four-role workflow](docs/agent-workflow.md). See [AGENTS.md](AGENTS.md) for the local checks, CI and upgrade acceptance.
<!-- /obsidian-plugin-workflow -->

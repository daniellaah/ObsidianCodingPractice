# Contributing to Coding Practice

Use a short-lived branch and open a pull request against `main`. Small fixes can start directly with a PR. Open an issue for reports or features that need discussion. Link an existing issue with `Closes #123` when the PR resolves it.

Use Node.js 24. Run `npm ci`, `npm run verify` and `git diff --exit-code -- styles.css` locally. For changes to import, ratings, scheduling or settings, exercise the affected behavior in an empty test vault and a disposable copy with practice history.

PRs and pushes to `main` run `verify (ubuntu-latest)` and attach the verified Linux build. For changes involving platform paths, installation or OS behavior, a maintainer can add `ci:macos` or `ci:windows` to the PR to request `verify (macos-latest)` or `verify (windows-latest)`, respectively. Apply both labels when both platforms are affected. Changing the labels runs verification for the current head, and the labels also apply to subsequent commits. Before merging, check that the latest head has passed Linux, every requested platform and independent review.

## Prepare a version PR

1. Pick the next `x.y.z` version. Set it in `manifest.json` and run `npm version <version> --no-git-tag-version` to update the package and lockfile. Add the version and its minimum supported Obsidian version to `versions.json`.
2. Write `docs/releases/<version>.md` for users. Describe what changed and any action needed for existing vaults. The release workflow uses this file as the GitHub Release description.
3. For changes to import, ratings or migration, test the candidate in an empty vault and a copy of a vault with practice history. Check the imported count, note bodies, ratings and settings. Record what you tested in the PR.

## Publish and verify the update

1. After the version PR merges, obtain separate maintainer authorization for the tag push and release publication, then tag its merge commit with the exact manifest version. For example, use `git tag 0.6.2 <merged-commit>` followed by `git push origin 0.6.2`.
2. The release workflow verifies the tagged source on all three operating systems. It uploads the Linux build's `main.js`, `manifest.json` and `styles.css` to a draft GitHub Release, compares the attachment digests with the verified files and publishes the release. If a job is interrupted, retry it from the Actions run. An already published release is checked by digest.
3. Check the new version and automated review on the existing Obsidian community listing. Allow time for the desktop index to sync. In a test vault with the previous release installed and a rated problem, open **Settings → Community plugins**, check for updates and update Coding Practice. Confirm the installed version, reopen Coding Practice and check the problem's note body, rating history and queue settings. [Community listing](https://community.obsidian.md/plugins/coding-practice)

See [AGENTS.md](AGENTS.md) for verification, review and merge requirements.

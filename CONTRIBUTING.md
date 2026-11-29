# Contributing to Coding Practice

Use a short-lived branch and open a pull request against `main`. Small fixes can start directly with a PR. Open an issue for user reports or features that need discussion. Link an existing issue with `Closes #123` in the PR.

Use Node.js 24. Run `npm ci` and `npm run verify` locally. The PR checks run the same verification on Linux, macOS and Windows. The Linux job also attaches the three installable plugin files to the workflow run. Merge after the checks pass.

After building, deploy locally with `npm run deploy -- "<vault path>"`. For a vault with a custom configuration folder, pass its name as the second argument, for example `npm run deploy -- "<vault path>" .obsidian-work`.

## Prepare a version PR

1. Pick the next `x.y.z` version. Set it in `manifest.json` and run `npm version <version> --no-git-tag-version` to update the package and lockfile. Add the version and its minimum supported Obsidian version to `versions.json`.
2. Write `docs/releases/<version>.md` for users. Describe what changed and any action needed for existing vaults. The release workflow uses this file as the GitHub Release description.
3. For changes to import, ratings or migration, test the candidate in an empty vault and a copy of a vault with practice history. Check the imported count, note bodies, ratings and settings. Record what you tested in the PR.

## Publish and verify the update

1. After the version PR is merged, tag its merge commit with the exact manifest version. For example, use `git tag 0.6.2 <merged-commit>` followed by `git push origin 0.6.2`.
2. The release workflow verifies the tagged source on all three operating systems. It uploads the Linux build's `main.js`, `manifest.json` and `styles.css` to a draft GitHub Release, compares the attachment digests with the verified files and publishes the release. If a job is interrupted, retry it from the Actions run. An already published release is checked by digest.
3. Check the new version and automated review on the existing Obsidian community listing. Allow time for the desktop index to sync. In a test vault with the previous release installed and a rated problem, open **Settings → Community plugins**, check for updates and update Coding Practice. Confirm the installed version, reopen Coding Practice and check the problem's note body, rating history and queue settings. [Community listing](https://community.obsidian.md/plugins/coding-practice)

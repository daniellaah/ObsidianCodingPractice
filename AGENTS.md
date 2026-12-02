# ObsidianCodingPractice development

Use Node.js 24 and install dependencies with `npm ci`. Run `npm run verify` and `git diff --exit-code -- styles.css`. For changes to import, ratings, scheduling or settings, exercise the affected behavior in an empty test vault and a disposable copy containing practice history.

Every PR requires `verify (ubuntu-latest)`. For platform-sensitive changes, a maintainer adds `ci:macos`, `ci:windows` or both to the PR. Before merging, confirm that the latest PR head passed Linux and every requested platform check. Release tags require all three platforms. See the [contribution and release guide](CONTRIBUTING.md).

Work on a short-lived branch based on the intended PR target (normally `main`). Link the relevant issue and describe observable acceptance criteria. For a bug fix, add a regression case when practical.

Before merging, obtain independent review and passing checks for the latest PR head. Record the tested commit, commands, results and any manual acceptance steps. Recheck after new commits. Describe the upgrade impact on existing vaults.

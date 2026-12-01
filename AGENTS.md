# Coding Practice development

## Verification and delivery

Use Node 24 and run `npm ci` in the clean candidate checkout. For group PRs, use the installed build queue to verify the issue branch and obtain the receipt for its exact head before pushing. The independent reviewer and all three CI checks must cover that head. Keep ordinary interactive commits and pushes within the maintainer's instructions for the current task.

After every merge, the project manager hands the PR to development in the original project group. Development runs the host-installed `delivery.py` against the registered primary checkout and reports the PR, merge SHA, sync, deployment and reload results there. The project manager follows up until each has an outcome. Documentation and workflow-only changes end after sync. Follow the [post-merge delivery procedure](docs/agent-workflow.md#合并后的交付) and the [project-specific delivery settings](CONTRIBUTING.md#post-merge-delivery).

<!-- obsidian-plugin-workflow -->
Read and follow [the project group's workflow](docs/agent-workflow.md) before acting on assigned issues.
Repository: `daniellaah/ObsidianCodingPractice`. Plugin: `coding-practice`. Use Node 24.
Full local verification (scoped checks follow the project workflow): `npm run verify` and `git diff --exit-code -- styles.css`.
Required PR checks: verify (ubuntu-latest), verify (macos-latest), verify (windows-latest).
Upgrade acceptance: Exercise import, mapped practice_log, scheduling and settings in an empty vault and one with practice history.
Dispatch and recovery: [.orca/README.md](.orca/README.md).
<!-- /obsidian-plugin-workflow -->

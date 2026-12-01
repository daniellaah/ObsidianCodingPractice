# Coding Practice for Obsidian

[![Latest release](https://img.shields.io/github/v/release/daniellaah/ObsidianCodingPractice)](https://github.com/daniellaah/ObsidianCodingPractice/releases/latest)
[![Check plugin](https://github.com/daniellaah/ObsidianCodingPractice/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/daniellaah/ObsidianCodingPractice/actions/workflows/check.yml)
[![Obsidian desktop 1.10.3 or later](https://img.shields.io/badge/Obsidian_desktop-1.10.3%2B-7C3AED)](https://community.obsidian.md/plugins/coding-practice)
[![MIT license](https://img.shields.io/github/license/daniellaah/ObsidianCodingPractice)](LICENSE)

Practice coding interview problems in Obsidian. Start with Blind 75, NeetCode 150 and NeetCode 250, keep your solutions in Markdown, and rate each attempt to schedule the next review.

<a id="中文使用指南"></a>

[Install in Obsidian](https://community.obsidian.md/plugins/coding-practice) · [User guide](docs/user-guide.md) · [中文使用指南](docs/user-guide.zh-CN.md)

[![Centered practice card showing today's progress and four ratings with their review intervals](docs/screenshots/practice.png)](docs/screenshots/practice.png)

## Quick start

1. Open **Settings → Community plugins → Browse** in Obsidian desktop. Search for **Coding Practice** by Bo Gao, then select **Install** and **Enable**.
2. Click the **Coding Practice** code icon in the ribbon. Check the destination folder and click **Import 250 problems**. All three lists import together, offline. Overlapping problems share one note and one review history.
3. In **Practice**, open the original problem to solve it. Use **Open note** to record your approach. Back on the practice card, choose **Again**, **Hard**, **Good** or **Easy**. The card shows the next interval before you rate. **Undo** reverses the last rating.
4. To grow the library, open **Library → Add problem**, paste a LeetCode or FastPrep link and click **Create note**. Leave **Add to today** checked to practice it immediately.

You can complete the whole session in the queue with a problem note and a rating. For example, you might revise a handwritten solution twice, or ask an external assistant to summarize a mock interview twice. In either case, choosing **Hard** once records one attempt and schedules one review. The assistant prompt and the FSRS trial are optional. You choose the recap wording, language and headings in your template or vault rules.

## Practice, library and activity

| Library | Activity |
| --- | --- |
| [![Library with list coverage, filters and problem rows](docs/screenshots/library.png)](docs/screenshots/library.png) | [![Activity with streaks, a practice calendar and daily attempts](docs/screenshots/activity.png)](docs/screenshots/activity.png) |
| Search by title or filter by pattern, difficulty and review status. Add a result to today's queue. | Select a calendar day to revisit its problems and ratings. |
| **Practice queue** | **Settings** |
| [![Expanded queue with overdue reviews and new problems](docs/screenshots/queue.png)](docs/screenshots/queue.png) | [![Settings for the problem folder, language and daily queue rules](docs/screenshots/settings-preview.png)](docs/screenshots/settings.png) |
| Switch problems, reorder the remaining queue or skip a problem for today. | Set a daily list, new and review limits, and the order in which problems appear. |

Screenshots show example practice history in a test vault. Select an image for the full-resolution view. The guides also show the first import, adding a problem, extra practice and the FSRS trial. [English guide](docs/user-guide.md) · [中文指南](docs/user-guide.zh-CN.md)

## Data and privacy

Each problem has a Markdown note. Its properties hold list memberships, ratings and review dates. Plugin settings and daily queue choices live in the vault's plugin data file. Import, rating and scheduling work offline. When adding a new LeetCode problem by URL, the plugin sends the problem slug to LeetCode to look up its number, title and difficulty. FastPrep uses the title you enter.

Progress, activity and review dates come from valid entries in the mapped `practice_log` property. To recover old ratings, first check the current note’s `# Practice History`, then run **Import legacy ratings from current note**. This command imports only when the mapped log property is missing. An existing log, including an empty list, takes precedence. If an earlier version already copied a mistaken rating, compare the log with your notes, correct that entry and run **Rebuild properties from history**.

## Contributing

Bug reports and feature requests are welcome. The Orca project manager hands each merged PR to development for local sync and follows up on any authorized deployment and reload. For development, use Node.js 24 and run `npm ci` followed by `npm run verify`. [Open an issue](https://github.com/daniellaah/ObsidianCodingPractice/issues/new/choose) · [Contributing guide](CONTRIBUTING.md) · [Orca group workflow](docs/agent-workflow.md)

## Credits and license

Yangshun Tay created **Blind 75**. The bundled list follows the NeetCode edition. **NeetCode** created NeetCode 150 and NeetCode 250. [Blind 75 by Yangshun Tay](https://www.techinterviewhandbook.org/best-practice-questions/) · [NeetCode 150](https://neetcode.io/practice/practice/neetcode150) · [NeetCode 250](https://neetcode.io/practice/practice/neetcode250)

The plugin code is distributed under the MIT license. The catalog documents the metadata sources and their notices. [MIT license](LICENSE) · [Catalog and attribution](catalog/README.md)

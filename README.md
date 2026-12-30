# Coding Practice for Obsidian

[![Latest release](https://img.shields.io/github/v/release/daniellaah/ObsidianCodingPractice)](https://github.com/daniellaah/ObsidianCodingPractice/releases/latest)
[![Check plugin](https://github.com/daniellaah/ObsidianCodingPractice/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/daniellaah/ObsidianCodingPractice/actions/workflows/check.yml)
[![Obsidian desktop 1.10.3 or later](https://img.shields.io/badge/Obsidian_desktop-1.10.3%2B-7C3AED)](https://community.obsidian.md/plugins/coding-practice)
[![MIT license](https://img.shields.io/github/license/daniellaah/ObsidianCodingPractice)](LICENSE)

Practice coding interview problems in Obsidian. Choose from 600 algorithm problems and 75 ML coding problems, keep your solutions in Markdown, and rate each attempt to schedule the next review.

<a id="中文使用指南"></a>

[Install in Obsidian](https://community.obsidian.md/plugins/coding-practice) · [User guide](docs/user-guide.md) · [中文使用指南](docs/user-guide.zh-CN.md)

[![Practice card with source and number chips, note and copy actions, and four rating shortcuts](docs/screenshots/practice.png)](docs/screenshots/practice.png)

## Quick start

1. Open **Settings → Community plugins → Browse** in Obsidian desktop. Search for **Coding Practice** by Bo Gao, then select **Install** and **Enable**.
2. Click the **Coding Practice** code icon in the ribbon. Check the destination folder and choose **Import 600 algorithms** or **Import 75 ML problems**. Import either track offline. To add the other later, open its **DSA** or **ML** tab. Overlapping problems share one note and one review history.
3. In **Practice**, open the original problem to solve it. Use the note icon below the title to record your approach. Back on the practice card, choose **Again**, **Hard**, **Good** or **Easy**. Hover over a rating to read its description. After you rate, the card advances. If you rate from a problem note instead, its notification offers **Undo**.
4. To grow the library, select **Add problem** on the **DSA** or **ML** tab, paste a LeetCode, Deep-ML or FastPrep link and click **Create note**. Leave **Add to today** checked to practice it immediately.

You can complete the whole session in the queue with a problem note and a rating. For example, you might revise a handwritten solution twice, or ask an external assistant to summarize a mock interview twice. In either case, choosing **Hard** once records one attempt and schedules one review. The assistant prompt and the FSRS trial are optional. You choose the recap wording, language and headings in your template or vault rules.

## Interview preparation

For a first pass, set **Learning mode** to **First pass**, select **Interview Core 412** and choose a daily new problem limit. The queue rotates patterns and favors problems seen across more companies. Choose **LeetCode 600** for full coverage. Ratings still update the review schedule. Switch to **Consolidation** for weak due problems, **Maintenance** for regular reviews or **Interview sprint** for timed practice. [How the lists and company counts work](catalog/README.md)

## ML Coding

In **ML**, import the 75 [Deep-ML](https://www.deep-ml.com/problems) problems, then choose **ML Core 30**, **ML Coding 60** or **LLM Coding 20** above the coverage bar. Core 30 is part of Coding 60, and five LLM problems overlap. Open the Deep-ML link on the practice card to solve a problem in your browser, then rate it in Obsidian. Deep-ML requires sign-in to open full problems.

Set daily limits for each track in **Settings → Coding Practice**. ML starts at one new problem and two reviews per day once ML notes exist. Both tracks share one queue. Import preserves today's queue. Use **Add** on either tab to practice a specific problem now.

| ML library | Mixed queue | Daily limits |
|---|---|---|
| [![ML Core 30 filter](docs/screenshots/ml-library.png)](docs/screenshots/ml-library.png) | [![One queue with separate progress for DSA and ML](docs/screenshots/ml-queue.png)](docs/screenshots/ml-queue.png) | [![Example ML settings in a test vault](docs/screenshots/ml-settings.png)](docs/screenshots/ml-settings.png) |

## Practice, DSA, ML and activity

| DSA | Activity |
| --- | --- |
| [![Library with list coverage, filters and problem rows](docs/screenshots/library.png)](docs/screenshots/library.png) | [![Activity with streaks, a practice calendar and daily attempts](docs/screenshots/activity.png)](docs/screenshots/activity.png) |
| Search by title or filter by pattern, difficulty and review status. Add a result to today's queue. | Select a calendar day to revisit its problems and ratings. |
| **Practice queue** | **Settings** |
| [![Practice queue with overdue reviews, new problems and a completed problem](docs/screenshots/queue.png)](docs/screenshots/queue.png) | [![Settings for the problem folder, language and daily queue rules](docs/screenshots/settings-preview.png)](docs/screenshots/settings.png) |
| Switch problems, reorder the remaining queue or skip a problem for today. | Set a daily list, new and review limits, and the order in which problems appear. |

Screenshots show example practice history in a test vault. Select an image for the full-resolution view. The guides also show the first import, adding a problem, extra practice and the FSRS trial. [English guide](docs/user-guide.md) · [中文指南](docs/user-guide.zh-CN.md)

## Data and privacy

Each problem has a Markdown note. Its properties hold list memberships, ratings and review dates. Plugin settings and daily queue choices live in the vault's plugin data file. Import, rating and scheduling work offline. When adding a new LeetCode problem by URL, the plugin sends the problem slug to LeetCode to look up its number, title and difficulty. Deep-ML matches the bundled catalog offline. For other Deep-ML links and FastPrep, supply the title.

Progress, activity and review dates come from valid entries in the mapped `practice_log` property. To recover old ratings, first check the current note’s `# Practice History`, then run **Import legacy ratings from current note**. This command imports only when the mapped log property is missing. An existing log, including an empty list, takes precedence. If an earlier version already copied a mistaken rating, compare the log with your notes, correct that entry and run **Rebuild properties from history**.

## Contributing

Bug reports and feature requests are welcome. For development, use Node.js 24 and run `npm ci` followed by `npm run verify`. [Open an issue](https://github.com/daniellaah/ObsidianCodingPractice/issues/new/choose) · [Contributing guide](CONTRIBUTING.md)

## Credits and license

Yangshun Tay created **Blind 75**. The bundled list follows the NeetCode edition. **NeetCode** created NeetCode 150 and NeetCode 250. [Blind 75 by Yangshun Tay](https://www.techinterviewhandbook.org/best-practice-questions/) · [NeetCode 150](https://neetcode.io/practice/practice/neetcode150) · [NeetCode 250](https://neetcode.io/practice/practice/neetcode250)

The plugin code is distributed under the MIT license. The catalog documents the metadata sources and their notices. [MIT license](LICENSE) · [Catalog and attribution](catalog/README.md)

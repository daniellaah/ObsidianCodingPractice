# Coding Practice user guide

[Project home](../README.md) · [中文使用指南](user-guide.zh-CN.md) · [Install in Obsidian](https://community.obsidian.md/plugins/coding-practice)

## Install and import the starter lists

1. In Obsidian desktop 1.10.3 or later, open **Settings → Community plugins**. If prompted, enable community plugins. Select **Browse**, search for **Coding Practice** by Bo Gao, then select **Install** and **Enable**.
2. Click the **Coding Practice** code icon in the ribbon or the remaining-problem count in the status bar to open the plugin.
3. The **Practice** tab shows the destination folder. A new vault uses `Coding/Problems`. To use another location, create a folder in the vault, select **Choose problem folder** and enter its path in settings.
4. Select **Import 607 algorithms** or **Import 75 ML problems**. The offline catalog creates one note per unique problem and records matching source lists in its `problem_sets` property. Use **DSA** or **ML** to switch tracks and choose a list. Practice history starts empty. If today’s saved queue is empty, select **Add practice problems** to start a batch after import.
5. If you already have problem notes or an import was interrupted, run **Import 607 algorithm problems** or **Import 75 ML problems from Deep-ML** from the command palette. It fills in missing problems and list memberships. Your configured folder takes precedence.

The ML import creates 75 notes in the **Deep-ML** subfolder. ML Core 30 is included in ML Coding 60. LLM Coding 20 shares five problems with the 60. Open Deep-ML from a card, sign in there to solve the problem, and rate it back in Obsidian. Imports preserve the saved queue for today.

New notes include `track: algorithm` or `track: ml`. Old notes without this property stay in the algorithm track unless their ID starts with `deepml:`. You can set `track: ml` on a custom problem. Existing notes and logs need no migration.

Blind 75 was created by Yangshun Tay. The catalog uses the edition published by NeetCode, which also created NeetCode 150 and NeetCode 250. [List sources and notices](../catalog/README.md)

![First import showing the three starter lists, destination folder and import button](screenshots/onboarding.png)

## Choose an interview plan

In **Settings → Coding Practice**, choose the learning mode and DSA scope, save the rules and choose whether to replan today. Upgrades keep maintenance mode unless you choose a different mode. The [catalog notes](../catalog/README.md) describe the company snapshot and lists.

- **First pass** picks only unrated problems in scope. Try LeetCode Core, five new problems a day and pause daily and extra ML picks. Your saved ML limits stay in place. Choose LeetCode All for all imported and manually added LeetCode problems. A restart counts ratings on or after the chosen start day and preserves older attempts. Ratings still schedule reviews for later modes. First-pass DSA ratings hide the interval. Completing the pass leaves it complete until you change the mode, scope or start date.
- **Consolidation** picks due DSA reviews only, prioritizing Again and then Hard.
- **Maintenance** restores regular due dates and the original pattern rotation.
- **Interview sprint** includes early reviews, offers a stopwatch and initially hides hints and difficulty. It gives priority to reviews not yet tried since the sprint began. ML quotas resume outside the first pass.

**First pass** picks unpracticed primary patterns first, then the least recently practiced. Rotation uses all scheduled ratings on active problems in scope, including those from before a mode switch or restart. The pass start date only determines which questions count as completed. With five new slots and five eligible patterns, you get five different patterns unless you set a lower pattern cap. Patterns repeat only when the eligible choices run out. When patterns have equal recency, a target company match and then frequency can break the tie.

**Interview sprint** still prioritizes the selected company for new questions. With popularity enabled, it rotates primary patterns within bands of 10+, 5–9, 3–4 and 0–2 companies, starting with the highest band.

Under **Daily practice · DSA**, choose a **Sub-pattern strategy** for new problems. First pass and sprint remember separate choices. Within each primary pattern, matches for your target company come first. The selected strategy then ranks the candidates.

| Strategy | Order within a pattern |
| --- | --- |
| A · Highest frequency first (sprint default) | Pick the highest company count. Rotate sub-patterns on ties. |
| B · Least recently practiced first (first-pass default) | Start with unseen sub-patterns, then the least recently practiced. Choose the highest company count when practice times tie. |
| C · Rotate within frequency bands | Choose the highest available band above, then use B within that band. |

Turning off **Prioritize interview frequency** removes company counts and bands from all three strategies. All then rotate by recency. Upgrading from the old rotation toggle uses the defaults unless rotation was explicitly off, in which case first pass also starts on A. Saved queues stay in place until the next day or an explicit replan.

Check **Activity** for rated coverage, remaining practice days and the latest Again or Hard results. The DSA interview lists show primary techniques. Other views retain note labels.

## What a new note contains

Adding a problem by link and importing a study list both create two empty sections. Use `# Code` for the reference solution and `# History` for each attempt’s code, reasoning, mistakes and review. Existing notes keep their headings and content.

Each new note starts with `problem_id`, `title`, `source`, `track`, `difficulty` and `practice_log: []`. The plugin adds `problem_sets`, `patterns`, `subpatterns` and `companies` when they have values. The first rating updates the log and adds `next_review`. If you rate from a problem note, **Undo** in the notification restores the previous properties and keeps any review you added in the meantime.

## Complete a practice session

Open **Practice**. Your first pending problem appears with today's progress above the card. Open the source link, solve the problem and choose the rating that describes your attempt. The queue, note and rating buttons work without an assistant or a vault rules file.

- **Handwritten notes.** Use the note icon below the title (**Open note**) to work through two versions of a solution. Save both. When you select **Good** once, the plugin records one attempt and sets the next review date.
- **External assistant.** Use the sparkles icon (**Copy practice prompt**) or press **C** to copy the problem title and note path. In Settings, you can customize the template to request hints one at a time or ask the assistant to append a recap under `# History` when you say “summarize.” Even if you ask for several revisions, only your rating advances today’s progress.

| Key | Rating | When to use it | Next review |
| --- | --- | --- | --- |
| 1 | Again | You needed a key hint or could not finish. | 1 day |
| 2 | Hard | You solved it independently but got stuck along the way. | Half the previous interval, rounded down, with a minimum of 3 days |
| 3 | Good | You solved it independently and can explain your approach. | Twice the days remembered, at least 7 days |
| 4 | Easy | You could implement and explain the solution fluently. | Three times the days remembered, at least 14 days |

For early practice, **Good** and **Easy** use the days since your last review, but the new interval stays at least as long as the previous one. For example, if you practice again one day into a 56-day interval, **Good** and **Easy** both schedule the next review 56 days from today. **Hard** schedules it in 28 days. A first rating of **Hard** gives you 3 days.

For late reviews, **Good** and **Easy** add half the overdue days (rounded down) to the previous interval, counting at most twice that interval as days remembered. All intervals are capped at 180 days. Only the last rating of each day affects scheduling.

Hover over a rating to read its description, or use its numbered shortcut. Saving a rating appends to the note's `practice_log` and advances the queue. Screen readers announce the problem and rating. They also announce the review interval except for first-pass DSA problems. When you rate from a problem note using a command or the note menu, the notification offers **Undo**. Undo keeps subsequent edits to your solution and recalculates the review date. If the entry changed or cannot be identified, the plugin asks you to check the log.

![Practice card with the source and number above the title, copy icons, and four rating shortcuts](screenshots/practice.png)

<details>
<summary>Practice card in a narrow pane with the dark theme</summary>

Except during first-pass DSA practice, rating buttons show the next review time, such as **tomorrow** or **in 7d**. At smaller widths the buttons wrap into two columns. **1–4** still rate.

![Practice card in a narrow pane with the dark theme](screenshots/practice-narrow-dark.png)

</details>

### Manage today's queue

- The queue always stays visible below the card, at every pane width. Choose a pending row to practice that problem. Completed titles stay in the history list, where the row menu can open the note. In the queue, the current problem keeps its place in the list, marked with an accent bar. Each row shows the difficulty in English and why the problem is due today: **New** in purple, **Review** in blue, **overdue** in orange, and **Added** or **Awaiting first schedule** in gray. **Esc** moves focus from the queue to the card.
- Select **Clear queue** on the right of the queue heading to remove today’s pending problems. Completed and skipped entries stay in place. To choose your next problem, open **DSA** or **ML** and select **Add** beside it.
- Drag a pending row or use **Alt + ↑ / ↓** to reorder it. The order is saved for the current local day. Reopening the practice tab resumes your selected pending problem or returns to the first pending problem if your selection has left the queue.
- Use the row's context menu to skip a problem for today. Restore it from the notification or the skipped section. To keep a problem out of future queues, suspend it. Resuming uses its existing review history.
- The plugin saves one ordered queue per problem folder and local day, after the library is indexed. If Obsidian is closed at midnight, the next startup creates the new day’s queue. Rating or skipping a problem removes only that row from pending practice. Reopening Obsidian resumes the saved queue.
- If you skipped any problems, the end screen shows the completed and skipped counts. Expand **Skipped today** and select **Restore** to return a problem to the queue.
- When the queue is empty, select **Add practice problems** on the card. Enter a count, expand **Preview problems**, then confirm. Suggestions use the library and active rules at the time of the request. With equal review and new limits, a batch of ten contains five of each when enough candidates are available. Confirming saves that batch in preview order. A category with a daily limit of zero is excluded.

![Practice queue with overdue reviews, new problems and a completed problem](screenshots/queue.png)

![The finished queue with one Add practice problems button above Skipped today and Done](screenshots/session-end.png)

![Extra practice dialog with a count and a preview of the proposed problem](screenshots/extra-practice.png)

### Keyboard controls

Focus the active **Practice**, **DSA**, **ML** or **Activity** tab and use **← / →** to switch pages. With the practice card focused, use **J / ↓** and **K / ↑** to move forward and back, **1–4** to rate, **O** to open the original problem, **Enter** to open its note and **C** to copy the practice prompt. With a queue row focused, **J / K** and the arrows move focus between rows. **Enter** or **Space** selects the row. **Esc** focuses the card, and rating, copy and open-original shortcuts always act on the card. You can use **Shift + F10** on a focused library title to open its actions.

## Browse the library and add a problem

**LeetCode Core** covers 412 interview problems. **LeetCode Hot** covers 240 problems seen across at least five companies. **LeetCode 100** is the Hot 100 study plan and **LeetCode 150** is Top Interview 150. If you also have problems from other sources, use **All DSA** beside **Add problem** to include them. If your daily plan previously used LeetCode 600, it appears as **LeetCode All (original 600)** until you save another scope. It stays limited to the original 600 IDs.

Select **LeetCode Design** in DSA or daily practice settings for 40 design problems. Run **Import 607 algorithm problems** once to add the seven new references to an existing 600-problem library. The other 33 appear automatically by ID. In **LeetCode All**, filter by **Design** and then a sub-pattern to find problems such as Time Based Key-Value Store alongside their original tags. The filter also includes personal Design tags. The curated list shares notes and ratings with other lists.

Open **DSA** for data structures and algorithms or **ML** for machine learning. Choose a study list above the coverage bar. Each tab keeps its own search and filters while you switch between them. The coverage figure counts problems practiced in that selection. Search by number or title and narrow the results by pattern, sub-pattern, company, difficulty or review status. These filters affect the table. Daily automatic picks follow the scope in settings. Click a title to open the Markdown note, or click **Add** in its row to put it first in today’s pending queue.

NeetCode 250 problems use individual technique labels such as DFS, BST and Traversal. A problem can have several labels or an empty list when the pattern is sufficient. Existing notes with their shipped labels use the revised classification in the library and queue automatically. You can keep your Markdown, custom goals and rating history in place.

![Library showing list coverage, search, filters and the queue action](screenshots/library.png)

1. Select **Add problem** on the **DSA** or **ML** tab or run **Coding Practice: Add a problem by link**.
2. Paste a supported LeetCode, leetcode.cn, Deep-ML or FastPrep problem URL. Deep-ML matches one of the 75 bundled titles offline or asks you to supply one. A new LeetCode problem requires a connection to look up its number, title and difficulty. For FastPrep, enter the title. Expand the optional fields to set difficulty or company tags.
3. Leave **Add to today** checked for immediate practice, or clear it to save the problem for later. Select **Create note**. An existing URL shows the matching problem and its queue status so you can reuse the note.

![Add problem dialog with a LeetCode URL and Add to today selected](screenshots/add-problem.png)

## Read your activity

**Activity** shows your current and longest streaks, active days, attempt count and practice calendar. Select a date in the calendar to see its problems and ratings directly below it. Multiple ratings on one day count as separate attempts. The last scheduling rating that day determines the next review.

![Activity calendar and practice records for the selected day](screenshots/activity.png)

Expand **FSRS trial** to compare upcoming review counts and cross-day predictions. The trial uses FSRS-6 with a 90% target retention. The daily queue uses the review dates calculated from your practice ratings.

![FSRS trial with historical predictions and upcoming due counts](screenshots/fsrs.png)

## Configure daily practice

Open **Settings → Coding Practice** and select **Save rules**. The new rules take effect immediately. When asked whether to replan today’s remaining queue, choose **Yes** to replace pending problems, manual additions and their ordering. Completed problems count toward the new limits of their own track and skipped problems stay skipped. For example, after three completed reviews, a new limit of 20 reviews and zero new problems allows up to 17 more reviews. Choose **No** or dismiss the prompt to keep the current queue. Extra practice and future daily queues use the saved rules either way.

| Setting | Default | Options and effect |
| --- | --- | --- |
| Algorithm practice scope | All | Limit automatic picks and extra-practice suggestions to one of the three study lists. |
| ML problem set | All ML problems | Choose ML Core 30, ML Coding 60 or LLM Coding 20 to narrow the ML pool. |
| ML limits | 2 reviews and 1 new problem | Set both to zero to pause ML. Unused slots stay in their track. |
| Algorithm limits | 10 reviews and 2 new problems | Set either limit to zero to disable automatic picks in that category. |
| Queue order | Reviews first | Start with reviews, start with new problems, alternate one of each starting with a review, or shuffle for the day. Each order presents the same picks. |

![Independent ML limits in a test vault set to two new problems and two reviews](screenshots/ml-settings.png)

The two tracks share the selected queue order. When adding extra practice in a mixed library, choose one track for the batch. In maintenance mode, reviews start with the earliest due date. For new problems, the queue selects the least recently practiced patterns and shares slots evenly among them. Within each pattern it rotates sub-patterns the same way. Never-practiced groups come first. Ratings anywhere in the same track count toward each label on the problem, so Tree / DFS and Graph / DFS have separate histories.

For each track, leave **Maximum patterns for new problems** blank for unlimited coverage. For example, 20 slots across three patterns split 7/7/6 when all three have enough candidates. If one runs short, its slots go to the other selected patterns. A problem with multiple patterns must fit within the cap and is picked once. Problems without a pattern can fill remaining slots.

On upgrade, existing notes appear under the canonical names in the library, filters and rotation. Both DP categories share Dynamic Programming history, both heap spellings share Heap / Priority Queue, and the remaining renamed patterns appear as Tree, Trie, Interval and Array & Hash. The plugin reads existing note properties and ratings in place. No reimport is needed.

On upgrade, existing study lists, limits and queue order carry over. Interleaving now alternates one review and one new problem. The same rules apply to settings scheduled for tomorrow.

The same page contains the interface language, the practice prompt template, and advanced note property mappings. The default follows the interface language. Editing the template saves its text across languages. **Restore default** resumes following the interface language. **Preview sample** fills the template with a sample problem. **Copy practice prompt** fills the same template with the selected problem. Both preserve your wording, spacing and line breaks. Each mapped field must use a distinct property name.

![Full plugin settings, including daily rules, the practice template and advanced mappings](screenshots/settings.png)

## Back up, update and troubleshoot

- **Back up the vault.** Include the problem folder and `.obsidian/plugins/coding-practice/data.json`. Notes contain your solutions, ratings, list memberships and suspension state. The data file contains settings and the ordered IDs of each folder’s daily queue, including additions and skips. If your vault uses a custom configuration folder, substitute its name for `.obsidian` in these paths. Restore both from the same backup when recovering the vault.
- **Update in Obsidian.** Open **Settings → Community plugins**, check for updates and update Coding Practice. Reopen a previously rated problem to inspect its history. For manual installation, copy `main.js`, `manifest.json` and `styles.css` from the same release into `.obsidian/plugins/coding-practice/`, restart Obsidian and enable the plugin. [Release downloads](https://github.com/daniellaah/ObsidianCodingPractice/releases)
- **Start scheduling an old problem.** Problems with only historical `backfill` entries appear under **Awaiting first schedule** in the library. The daily queue uses a new-problem slot for their first scheduled attempt.
- **Rebuild review properties.** Each rating appends to `practice_log` and updates `next_review`. On upgrade, the plugin applies the new rules to existing ratings as it indexes the library. It updates changed `next_review` dates automatically and keeps your logs, note bodies and today's saved queue. After correcting the log, you can refresh the due date with **Coding Practice: Rebuild properties from history**. Existing `last_practiced`, `review_interval`, `practice_count` and `practice_status` values stay at their pre-upgrade values. You can remove those four properties if you no longer use them in other views.
- **Import old ratings for one note.** Open the note and check the dates and ratings under `# Practice History`. Run **Coding Practice: Import legacy ratings from current note** to copy recognized entries if the mapped log property is missing. The command keeps the body and skips any existing log, including an empty list. You can retry after a failed write. For a mixed history, compare the body and log and add only missing entries. Earlier imports carry no reliable source marker. If you find an accidental entry, correct it in the log and rebuild the review properties.
- **Resolve a missing or duplicate ID.** Open the affected note from the library's diagnostics section. If its source URL uniquely identifies the problem, review and confirm the suggested repair. When two notes describe the same problem, keep the working copy in the problem folder and move the archive copy outside it.

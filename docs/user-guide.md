# Coding Practice user guide

[Project home](../README.md) · [中文使用指南](user-guide.zh-CN.md) · [Install in Obsidian](https://community.obsidian.md/plugins/coding-practice)

## Install and import the starter lists

1. In Obsidian desktop 1.10.3 or later, open **Settings → Community plugins**. If prompted, enable community plugins. Select **Browse**, search for **Coding Practice** by Bo Gao, then select **Install** and **Enable**.
2. Click the **Coding Practice** code icon in the ribbon or the remaining-problem count in the status bar to open the plugin.
3. The **Practice** tab shows the destination folder. A new vault uses `Coding/Problems`. To use another location, create a folder in the vault, select **Choose problem folder** and enter its path in settings.
4. Select **Import 607 algorithms**. The offline catalog creates one note per unique problem and records matching source lists in its `problem_sets` property. Choose a list in **LeetCode**. Practice history starts empty. If today’s saved queue is empty, select **Add practice problems** to start a batch after import.
5. If you already have problem notes or an import was interrupted, run **Import 607 algorithm problems** from the command palette. It fills in missing problems and list memberships. Your configured folder takes precedence.

Blind 75 was created by Yangshun Tay. The catalog uses the edition published by NeetCode, which also created NeetCode 150 and NeetCode 250. [List sources and notices](../catalog/README.md)

![First import showing the three starter lists, destination folder and import button](screenshots/onboarding.png)

## Mastery

Mastery estimates progress from self-ratings without affecting scheduling. Only the last scheduled rating per day counts. Backfills count towards practice coverage only.

| Level | Evidence |
| --- | --- |
| Unpracticed | No valid history |
| Weak | Latest scheduled rating is Again |
| Learning | Latest scheduled rating is Hard, or only backfills exist |
| Familiar | Latest scheduled rating is Good or Easy, short of mastery |
| Mastered | An uninterrupted run of Good or Easy ratings spanning at least seven days. Again or Hard resets the run |

The mastery rate divides mastered problems by practiced problems. Each problem counts once per group. Groups with fewer than three practiced problems show counts only.

## Explore Patterns

Choose **Patterns** to browse your indexed problems by interview group or note classification. Search by title, number, pattern, or sub-pattern. Select a pattern, expand a group, and follow a problem link to open its Markdown note. Hold Ctrl or Command to open another tab. The compact layout provides a pattern picker. Progress counts distinct rated problems per pattern, including backfills. Searching does not change the queue or the notes.

Sort patterns and sub-patterns by name, most weak problems, lowest mastery, or last practice date. Least recently practiced puts unpracticed groups first. Rates with too few samples appear last when sorting by mastery. Search narrows the list without changing group totals.

Choose a pattern and optionally a sub-pattern. **Targeted practice** adds up to three search matches to the front of today’s queue. It prioritizes weak, learning, unpracticed, familiar and mastered problems in that order, oldest practice first within a level. **Select problems** lets you pick a batch or select all eligible matches in the same order. Changing the group or search resets selection. Both actions skip queued, completed today, skipped, suspended or conflicting problems and leave automatic rules unchanged.

### Practice workspace

Wide panes put the queue on the left. Choose Focus mode to hide it and press Escape to return. Expand Practice history on the card for individual ratings, including same-day changes and backfills. Review notes opens the note and targets its History heading when available.

Start the timer in any mode. Pause excludes breaks. Reset or switching problems discards unsaved time. Rating from the card after at least one second adds `seconds=N` to that log entry. Older entries remain untimed.

After Again or Hard, optionally choose one cause for the previous problem before the next rating. The queue advances immediately. Choosing a cause adds a `cause=` flag to that entry. If the note changed, the plugin leaves it alone.

Expand Similar problems on the card or the previous rating to find up to three eligible problems in shared sub-patterns across the library. Unpracticed and weak problems come first. Use + to queue one. Hide hints suppresses recommendations.

Compare variants in Patterns or under Similar problems. A pair appears when both notes exist and at least one matches. Open each note, discuss the changed constraint and add eligible members in the order shown.

Before rating, optionally mark Independent, With hints or Unfinished. Click again to clear. Only a marked result saves an `outcome=` flag. The independent solve rate divides Independent by all marked results, including unfinished attempts. Ratings alone never imply this outcome. The time total only includes timed entries. Neither metric changes scheduling.

### Learning trends in Activity

Compare the last 7 or 30 days with the preceding period of equal length. Both periods use the current daily list, excluding suspended problems and backfills. The last scheduled rating per problem per day counts. Rated problems are distinct. Newly mastered problems moved into mastery between the start and end of a period. Repeated means Again or Hard on at least two days in that period. The Good or Easy review rate excludes first attempts and requires three cross-day reviews.

Error causes count the final scheduled rating per problem each day. Expand a cause to see a practice tip and start a drill with distinct problems.

Current weak topics use the latest scheduled rating through today, regardless of the trend window or selected calendar date. They follow the saved Patterns grouping, defaulting to interview groups. Expand a topic to open notes or add eligible weak problems to today’s queue.

### Generate and refresh pattern notes

Use **Generate notes** in Patterns or run **Generate or update pattern notes**. Preview a sibling folder such as `Coding/Patterns` and choose **Interview groups** or **Note classifications**. Expand each changed path to inspect the edits. The first confirmed write saves the destination and grouping for that library. Use the same mode for later updates.

Use **Open note** on a pattern to write in the native editor. Keep your summaries under **My Notes**, outside the marked lists. Rerun the command after moving problems. Removing the last link leaves the heading and your notes in place. Conflicting files or edits inside marked lists stop generation. Refresh after resolving the reported path. The command never edits problem notes, grades or the daily queue.

### Manage patterns and sub-patterns

Use **Manage** on the Patterns tab or run **Manage patterns and sub-patterns**. Choose the action, select the pattern and optional sub-pattern, then enter an English name. Preview every change. A pattern rename creates the new page, updates explicit properties and resolved incoming links, and moves the old page to the trash. An inferred sub-pattern can be renamed without replacing the problem's technique tags.

When you create a sub-pattern, use **Add problems (optional)** to search by number or title. Selections persist when the search changes. Confirm the selected count in the preview. Each chosen problem keeps its original tags and receives an additional reference in `cp_group_overrides`. Renaming the new group keeps these references intact.

The manager keeps the previous operation's full file contents in `Coding Practice recovery.json` in the pattern directory. This file can include private notes and is part of the vault. Check your vault sync settings before confirming. **Undo last classification change** previews a restore and stops if a file has newer edits. Back up your vault before reorganizing it.

### Move, merge, split, or delete

Refresh generated pages before reorganizing a library. Choose **Move sub-pattern** to take a complete section and its notes to another pattern. Merge two patterns or two sub-patterns under one parent by choosing which should survive. Rename colliding children first. Old names remain as references so the original catalog cannot recreate a retired group on refresh.

For **Split sub-pattern**, name the new section, then check the problems that should move. Keep at least one problem in the original section, which retains your summary. The new assignment is recorded in the selected problem's `cp_group_overrides` property. Keep this property reserved for the plugin. Group changes may affect future practice picks. They do not change ratings or reorder the saved queue.

Only unused custom items without notes, children or inbound links can be deleted. Each action shows a preview and uses the same recovery file. Review the file changes before confirming. Undo affects only the latest operation.

## Choose an interview plan

In **Settings → Coding Practice**, choose the learning mode and LeetCode scope, save the rules and choose whether to replan today. Upgrades keep maintenance mode unless you choose a different mode. The [catalog notes](../catalog/README.md) describe the company snapshot and lists.

- **First pass** picks only unrated problems in scope. Try LeetCode Core with five new problems a day. Choose LeetCode All for all imported and manually added LeetCode problems. A restart counts ratings on or after the chosen start day and preserves older attempts. Ratings still schedule reviews for later modes. First-pass LeetCode ratings hide the interval. Completing the pass leaves it complete until you change the mode, scope or start date.
- **Consolidation** picks due LeetCode reviews only, prioritizing Again and then Hard.
- **Maintenance** restores regular due dates and the original pattern rotation.
- **Interview sprint** includes early reviews, offers a stopwatch and initially hides hints and difficulty. It gives priority to reviews not yet tried since the sprint began.

**First pass** picks unpracticed primary patterns first, then the least recently practiced. Rotation uses all scheduled ratings on active problems in scope, including those from before a mode switch or restart. The pass start date only determines which questions count as completed. With five new slots and five eligible patterns, you get five different patterns unless you set a lower pattern cap. Patterns repeat only when the eligible choices run out. When patterns have equal recency, a target company match and then frequency can break the tie.

**Interview sprint** still prioritizes the selected company for new questions. With popularity enabled, it rotates primary patterns within bands of 10+, 5–9, 3–4 and 0–2 companies, starting with the highest band.

Under **Daily practice**, choose a **Sub-pattern strategy** for new problems. First pass and sprint remember separate choices. Within each primary pattern, matches for your target company come first. The selected strategy then ranks the candidates.

| Strategy | Order within a pattern |
| --- | --- |
| A · Highest frequency first (sprint default) | Pick the highest company count. Rotate sub-patterns on ties. |
| B · Least recently practiced first (first-pass default) | Start with unseen sub-patterns, then the least recently practiced. Choose the highest company count when practice times tie. |
| C · Rotate within frequency bands | Choose the highest available band above, then use B within that band. |

Turning off **Prioritize interview frequency** removes company counts and bands from all three strategies. All then rotate by recency. Saved queues stay in place until the next day or an explicit replan.

Check **Activity** for rated coverage, remaining practice days and the latest Again or Hard results. The LeetCode interview lists show primary techniques. Other views retain note labels.

## What a new note contains

Adding a problem by link and importing a study list both create two empty sections. Use `# Code` for the reference solution and `# History` for each attempt’s code, reasoning, mistakes and review. Existing notes keep their headings and content.

Each new note starts with `problem_id`, `title`, `source`, `difficulty` and `practice_log: []`. The plugin adds `problem_sets`, `patterns`, `subpatterns` and `companies` when they have values. The first rating updates the log and adds `next_review`. If you rate from a problem note, **Undo** in the notification restores the previous properties and keeps any review you added in the meantime.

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

Hover over a rating to read its description, or use its numbered shortcut. Saving a rating appends to the note's `practice_log` and advances the queue. Screen readers announce the problem and rating. They also announce the review interval except for first-pass LeetCode problems. When you rate from a problem note using a command or the note menu, the notification offers **Undo**. Undo keeps subsequent edits to your solution and recalculates the review date. If the entry changed or cannot be identified, the plugin asks you to check the log.

![Practice card with the source and number above the title, copy icons, and four rating shortcuts](screenshots/practice.png)

<details>
<summary>Practice card in a narrow pane with the dark theme</summary>

Except during first-pass LeetCode practice, rating buttons show the next review time, such as **tomorrow** or **in 7d**. At smaller widths the buttons wrap into two columns. **1–4** still rate.

![Practice card in a narrow pane with the dark theme](screenshots/practice-narrow-dark.png)

</details>

### Manage today's queue

- The queue always stays visible below the card, at every pane width. Choose a pending row to practice that problem. Completed titles stay in the history list, where the row menu can open the note. In the queue, the current problem keeps its place in the list, marked with an accent bar. Each row shows the difficulty in English and why the problem is due today: **New** in purple, **Review** in blue, **overdue** in orange, and **Added** or **Awaiting first schedule** in gray. **Esc** moves focus from the queue to the card.
- Select **Clear queue** on the right of the queue heading to remove today’s pending problems. Completed and skipped entries stay in place. To choose your next problem, open **LeetCode** and select **Add** beside it.
- Drag a pending row or use **Alt + ↑ / ↓** to reorder it. The order is saved for the current local day. Reopening the practice tab resumes your selected pending problem or returns to the first pending problem if your selection has left the queue.
- Use the row's context menu to skip a problem for today. Restore it from the notification or the skipped section. To keep a problem out of future queues, suspend it. Resuming uses its existing review history.
- The plugin saves one ordered queue per problem folder and local day, after the library is indexed. If Obsidian is closed at midnight, the next startup creates the new day’s queue. Rating or skipping a problem removes only that row from pending practice. Reopening Obsidian resumes the saved queue.
- If you skipped any problems, the end screen shows the completed and skipped counts. Expand **Skipped today** and select **Restore** to return a problem to the queue.
- When the queue is empty, select **Add practice problems** on the card. Enter a count, expand **Preview problems**, then confirm. Suggestions use the library and active rules at the time of the request. With equal review and new limits, a batch of ten contains five of each when enough candidates are available. Confirming saves that batch in preview order. A category with a daily limit of zero is excluded.

![Practice queue with overdue reviews, new problems and a completed problem](screenshots/queue.png)

![The finished queue with one Add practice problems button above Skipped today and Done](screenshots/session-end.png)

![Extra practice dialog with a count and a preview of the proposed problem](screenshots/extra-practice.png)

### Keyboard controls

Focus the active **Practice**, **LeetCode**, **Patterns** or **Activity** tab and use **← / →** to switch pages. With the practice card focused, use **J / ↓** and **K / ↑** to move forward and back, **1–4** to rate, **O** to open the original problem, **Enter** to open its note and **C** to copy the practice prompt. With a queue row focused, **J / K** and the arrows move focus between rows. **Enter** or **Space** selects the row. **Esc** focuses the card, and rating, copy and open-original shortcuts always act on the card. You can use **Shift + F10** on a focused library title to open its actions.

## Browse the library and add a problem

**LeetCode Core** covers 412 interview problems. **LeetCode Hot** covers 240 problems seen across at least five companies. **LeetCode 100** is the Hot 100 study plan and **LeetCode 150** is Top Interview 150. **LeetCode All** includes every indexed LeetCode problem, including those you add by URL.

Select **LeetCode Design** in the library or daily practice settings for 40 design problems. In **LeetCode All**, filter by **Design** and then a sub-pattern to find problems such as Time Based Key-Value Store alongside their original tags. The filter also includes personal Design tags. The curated list shares notes and ratings with other lists.

Open **LeetCode** for data structures and algorithms. Choose a study list above the coverage bar. The library keeps your search and filters when you switch tabs. The coverage figure counts problems practiced in that selection. Search by number or title and narrow the results by pattern, sub-pattern, company, difficulty or review status. These filters affect the table. Daily automatic picks follow the scope in settings. Click a title to open the Markdown note, or click **+** in its row to put it first in today’s pending queue.

Filter by the mastery icons above the table. Counts reflect search and other filters before applying review status. Due includes overdue problems and excludes suspended ones.

NeetCode 250 problems use individual technique labels such as DFS, BST and Traversal. A problem can have several labels or an empty list when the pattern is sufficient. The plugin uses your personal labels as written in the note properties.

![Library showing list coverage, search, filters and the queue action](screenshots/library.png)

1. Select **Add problem** on the **LeetCode** tab or run **Coding Practice: Add a problem by link**.
2. Paste a problem link from leetcode.com or leetcode.cn. The plugin looks up the problem number, title and difficulty online. You can override the title and difficulty or add company tags.
3. Leave **Add to today** checked for immediate practice, or clear it to save the problem for later. Select **Create note**. An existing URL shows the matching problem and its queue status so you can reuse the note.

![Add problem dialog with a LeetCode URL and Add to today selected](screenshots/add-problem.png)

## Read your activity

**Activity** shows your current and longest streaks, active days, attempt count and practice calendar. Select a date in the calendar to see its problems and ratings directly below it. Multiple ratings on one day count as separate attempts. The last scheduling rating that day determines the next review.

![Activity calendar and practice records for the selected day](screenshots/activity.png)

The calendar covers the whole library for the last 365 days. Select a date to see each recorded time, outcome, cause and rating. Expand **FSRS trial** to compare upcoming review counts and cross-day predictions. The trial uses FSRS-6 with a 90% target retention. The daily queue uses the review dates calculated from your practice ratings.

![FSRS trial with historical predictions and upcoming due counts](screenshots/fsrs.png)

## Configure daily practice

Open **Settings → Coding Practice** and select **Save rules**. The new rules take effect immediately. When asked whether to replan today’s remaining queue, choose **Yes** to replace pending problems, manual additions and their ordering. Completed problems count toward the new limits and skipped problems stay skipped. For example, after three completed reviews, a new limit of 20 reviews and zero new problems allows up to 17 more reviews. Choose **No** or dismiss the prompt to keep the current queue. Extra practice and future daily queues use the saved rules either way.

| Setting | Default | Options and effect |
| --- | --- | --- |
| Daily practice scope | LeetCode All | Limit automatic picks and extra practice to one study list. |
| Algorithm limits | 10 reviews and 2 new problems | Set either limit to zero to disable automatic picks in that category. |
| Queue order | Reviews first | Start with reviews, start with new problems, alternate one of each starting with a review, or shuffle for the day. Each order presents the same picks. |

In maintenance mode, reviews start with the earliest due date. For new problems, the queue selects the least recently practiced patterns and shares slots evenly among them. Within each pattern it rotates sub-patterns the same way. Never-practiced groups come first. Ratings across the library count toward each label on the problem, so Tree / DFS and Graph / DFS have separate histories.

Leave **Maximum patterns for new problems** blank for unlimited coverage. For example, 20 slots across three patterns split 7/7/6 when all three have enough candidates. If one runs short, its slots go to the other selected patterns. A problem with multiple patterns must fit within the cap and is picked once. Problems without a pattern can fill remaining slots.

Only notes with a positive numeric `leetcode:` ID enter the library. The plugin reads personal patterns and sub-patterns directly from note properties. It does not rename them or import ratings from the body.

The same page contains the interface language, the practice prompt template, and advanced note property mappings. The default follows the interface language. Editing the template saves its text across languages. **Restore default** resumes following the interface language. **Preview sample** fills the template with a sample problem. **Copy practice prompt** fills the same template with the selected problem. Both preserve your wording, spacing and line breaks. Each mapped field must use a distinct property name.

![Full plugin settings, including daily rules, the practice template and advanced mappings](screenshots/settings.png)

## Back up, update and troubleshoot

- **Back up the vault.** Include the problem folder and `.obsidian/plugins/coding-practice/data.json`. Notes contain your solutions, ratings, list memberships and suspension state. The data file contains settings and the ordered IDs of each folder’s daily queue, including additions and skips. If your vault uses a custom configuration folder, substitute its name for `.obsidian` in these paths. Restore both from the same backup when recovering the vault.
- **Update in Obsidian.** Open **Settings → Community plugins**, check for updates and update Coding Practice. Reopen a previously rated problem to inspect its history. For manual installation, copy `main.js`, `manifest.json` and `styles.css` from the same release into `.obsidian/plugins/coding-practice/`, restart Obsidian and enable the plugin. [Release downloads](https://github.com/daniellaah/ObsidianCodingPractice/releases)
- **Start scheduling an old problem.** Problems with only historical `backfill` entries appear under **Awaiting first schedule** in the library. The daily queue uses a new-problem slot for their first scheduled attempt.
- **Rebuild review properties.** Each rating appends to `practice_log` and updates `next_review`. Run **Rebuild properties from history** after correcting a log entry.

- **Resolve a missing or duplicate ID.** Open the affected note from the library's diagnostics section. If its source URL uniquely identifies the problem, review and confirm the suggested repair. When two notes describe the same problem, keep the working copy in the problem folder and move the archive copy outside it.

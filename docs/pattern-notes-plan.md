# LeetCode Pattern Notes and Classification Management

**Implementation plan** · Based on [PR #101](https://github.com/daniellaah/ObsidianCodingPractice/pull/101) at `cc883e1`. The shipped commands are available in the Patterns tab and command palette. See the [user guide](user-guide.md#explore-patterns) for the workflow.

Open `Graph.md` to review your explanations and follow a link to practice a problem. Rename Graph to Graph Algorithms or a sub-pattern to Flood Fill from the library. Keep your summaries, links, and practice history through each change.

## Decisions for review

| Decision | Recommendation | Example |
| --- | --- | --- |
| How should problems be grouped? | Default to interview sub-patterns. Offer **Use note classifications** for a directory organized by personal tags. | #200 appears once under **Grid Search and Connected Components** by default. With note classifications, it appears under DFS, BFS, and DSU. |
| Where should classifications live? | Keep personal classifications in each problem's Markdown properties. Use the bundled catalog for suggested groupings. | Editing a problem note changes its grouping on the next refresh. There is no second copy of personal classifications in plugin data. |
| When should pages change? | Run **Generate or update pattern notes**, review a preview, then confirm. | Opening the vault, editing a note, or recording a rating never triggers a write to a pattern page. |
| How should I reorganize classifications? | Open **Manage patterns and sub-patterns** from the LeetCode library or command palette. The first release supports creating and renaming both levels. | A rename can change a file name, heading, classification properties, and link targets in one reviewed operation. |
| What stays fixed when a name changes? | Give each pattern and sub-pattern an immutable ID. Keep parent relationships separate from names. | Renaming Graph / DFS leaves Tree / DFS alone. Existing ratings stay attached to the same LeetCode IDs. |

**Language rule** — Use English for all generated content, including file names, headings, sub-pattern names, prompts, link labels, placeholders, and diagnostics. Leave personal notes in their original language. Never translate or rewrite user-authored text. If a custom label needs an English display name, request one in the preview and preserve the original property. Use the real file path as the link target even when its name is in another language.

The [English sub-pattern list](pattern-notes-labels.md) covers all 161 groups, with a problem count and an example for each. The catalog maps its source labels to English names in `catalog/skills.json`. Use the reviewed English names for new imports and generated headings unless the vault has a saved English name for that ID. Keep the same problem IDs, group memberships, and Design cross-listings. Generating pages for existing notes leaves their original properties unchanged.

## Patterns tab and interaction design

The main navigation reads **Practice · LeetCode · Patterns · Activity**. Opening Patterns loads the indexed LeetCode library, independent of the current study list and today's queue. Opening a problem or a pattern note uses Obsidian's native editor. Practice shortcuts stay inactive while browsing.

### Layout at a glance

The example below uses only the three sample problems. Counts reflect distinct problems with at least one recorded attempt, including backfills. A cross-listed problem counts once in each relevant group and once in the overall total.

```text
Practice     LeetCode     Patterns     Activity
                          ━━━━━━━━
Patterns                         [Generate notes] [Manage]
[ Search patterns or problems         ] [Interview groups ▾]
──────────────────────────┬────────────────────────────────────────
Graph                1/3  │ Graph                    [Open note]
                          │ 1 of 3 practiced  ━━━━━──────────
                          │
                          │ ▾ Grid Search and Connected Components  1/2
                          │   ✓  200. Number of Islands
                          │   ○  695. Max Area of Island
                          │ ▸ Multi-Source BFS                       0/1
```

- **Wide panes** use two columns. The left list shows the active pattern with an accent edge and a practiced/total count. The right side shows its name, a labeled progress bar, and expandable sub-patterns with independent counts. The first group opens by default. Problem rows pair a status icon with a linked number and title.
- **Compact panes** at 640 px or below replace the left list with a native pattern picker. The toolbar wraps, long names break across lines, and counts stay visible. At 320 px, the user can reach every action without horizontal scrolling. Use Obsidian theme variables, readable focus rings, and text or icons alongside color in both light and dark themes.
- **Search** accepts pattern names, sub-patterns, numbers, and title words. Matching a parent shows all its groups. Matching a problem reveals its group. Search changes visibility only. Clear the query to return to the previous selection. Keep search and expanded groups when switching tabs in one view. Reset when the problem folder changes.
- **Keyboard** users navigate the main tabs with arrow keys. Tab advances through the toolbar, pattern list, disclosures, and links. Enter opens links, Space toggles buttons, Escape clears search or closes the current dialog. Ctrl/Cmd-click opens a note in another tab. After cancel or apply, restore focus to the initiating control or the renamed item. Expose selection, expansion, progress, and result announcements to assistive technology.

### User journeys

1. **Browse and write.** Search for 200, open Grid Search and Connected Components, then open the problem. Return to Patterns and choose **Open note** to edit Graph in Obsidian. For an ungenerated page, offer **Generate notes**. The plugin never edits the user's summary in the browser.
2. **Generate.** Select the grouping mode and destination. Review affected files, additions, removals, and conflicts. Expand a file to inspect the diff. Show a disabled apply action while checking or writing. Cancel writes nothing. Report the number of updated pages, link to the result, and show **Up to date** on a repeat run.
3. **Manage.** Select a parent or child, choose an action, and fill in the name or destination. Keep the current name visible. Validate empty names, invalid paths, and collisions inline. Present a preview with explicit file counts, then require confirmation. Restore the selected ID after a rename. Provide **Undo last classification change** for saved operations.
4. **Reorganize.** Pick a destination for a move or merge. Display both groups, overlaps, and affected notes before applying. For a split, review individual problem selections. Deletion shows unmet safety conditions. A menu and form provide a keyboard-accessible route for every operation. Drag-and-drop is optional and must only open a preview.

### States and checks

| State | What the user sees and can do |
| --- | --- |
| Loading | Announce indexing. Wait for a complete library before enabling writes. |
| Empty library | Explain where to import LeetCode problems. Keep custom creation available once management ships. |
| No matches | Show a clear-search action and keep the query editable. |
| Classification missing | Show an Uncategorized group and identify unresolved problems before generation. |
| Conflict or stale preview | Display the affected path and reason. Preserve the user's input and offer a fresh preview. |
| Interrupted write | List completed paths and show recovery actions. Disable duplicate submissions. |
| Success | Announce changes, keep the selected pattern, and provide the relevant open or undo action. |

Check both themes at 320, 640, and 1024 px, including long names, keyboard-only operation, empty data, a 607-problem library, and returning from the native editor. Ship in sequence. First deliver browsing and English grouping, then note generation, then creation and renaming, then structural operations. Each batch requires independent review and green checks on its own latest commit before the next begins.

## Manage patterns and sub-patterns

The tab shows a searchable hierarchy with progress counts and linked problems. Select a pattern, then choose **Manage**. Use the action and classification pickers to select a specific operation and review its scope. **Create pattern** is available even in an empty library. Each action opens a preview with **Cancel** and **Apply changes**.

| Priority | Action | Result after confirmation |
| --- | --- | --- |
| P0 · First release | Create a pattern | Assign a new ID and create an English Markdown page with space for personal notes. Keep it even with zero problems. |
| P0 · First release | Create a sub-pattern | Choose a parent, create an ID, and append an empty section. Optionally select problems to assign. Show each property edit and preserve unrelated assignments. |
| P0 · First release | Rename a pattern | Rename its file and top-level heading. Update matching metadata, resolved links, and filter labels. Retain all child IDs and summaries. |
| P0 · First release | Rename a sub-pattern | Update its second-level heading, matching metadata, links, and filter labels within the selected parent. Preserve the section's position and body. |
| P1 | Move a sub-pattern | Choose a new parent. Move the entire section with its ID, notes, and links. Preview how assignments and future group rotation will change. |
| P1 | Merge patterns or sub-patterns | Choose a surviving ID at the same level. Redirect references, deduplicate memberships, and resolve child-name collisions. Keep both sets of notes in separate, labeled sections until the user consolidates them. |
| P1 | Delete an unused classification | Allow deletion only for a custom item with no problems, children, inbound references, or personal content. Show what will be removed and provide recovery. Protect built-in items. |
| P2 | Split a sub-pattern | Choose destinations for each problem. Show unassigned and overlapping selections. Keep the original summary intact until the user chooses where it belongs. |

### Example rename preview

Assume the sample vault below contains #200, #695, and #994. First rename **Graph** to **Graph Algorithms**, then rename **Grid Search and Connected Components** to **Flood Fill**.

| Preview item | Pattern rename | Sub-pattern rename |
| --- | --- | --- |
| Page or heading | `Graph.md` → `Graph Algorithms.md` and the corresponding H1 | Only the selected H2 changes to `Flood Fill` |
| Problem properties | Three matching `patterns` entries change from `Graph` to `Graph Algorithms` | Zero property edits when #200 and #695 only store technique tags. Keep DFS, BFS, and DSU. Update an explicit matching sub-pattern if present. |
| Links and filters | Retarget links to the renamed page, including heading fragments. Keep the selected filter active. | Retarget links to that heading. Keep #994 under Multi-Source BFS. |
| Next refresh | Reuse the renamed page and its existing sections | List #200 and #695 under Flood Fill. Do not recreate the old heading. |

The preview distinguishes **problems in the group** from **files that will change**. It lists old and new paths, property and link edits, unchanged inferred memberships, conflicts, and a per-file diff. Canceling either operation makes no changes.

## What the vault will look like

For a problem root of `Coding/Problems`, create a sibling folder named `Coding/Patterns`. Use the configured problem root to suggest the location and allow the user to change it in the preview. Each output folder uses one grouping mode.

```text
Coding/
├── Problems/
│   └── LeetCode/
└── Patterns/
    ├── Binary Search.md
    ├── Design.md
    ├── Graph.md
    └── Tree.md
```

The following example shows `Graph.md` for a vault containing #200, #695, and #994. A new page starts with an empty introduction and empty **My Notes** sections. The paragraphs below illustrate what a person might add. The list markers are abbreviated.

```markdown
# Graph

First decide whether the problem asks about connectivity, distance, or dependencies.

## Grid Search and Connected Components

### My Notes

For #200, count each newly discovered island. For #695, count the cells in each
island and keep the largest area. Mark cells as visited when enqueuing them
so that two neighbors cannot enqueue the same cell.

### Related Problems

<!-- coding-practice:start -->
- [[Coding/Problems/LeetCode/LeetCode_0200_Number_of_Islands|200. Number of Islands]] · DFS, BFS, DSU
- [[Coding/Problems/LeetCode/LeetCode_0695_Max_Area_of_Island|695. Max Area of Island]] · DFS, BFS
<!-- coding-practice:end -->

## Multi-Source BFS

### My Notes

Enqueue all initially rotten oranges together. One complete BFS layer represents
one minute of elapsed time.

### Related Problems

<!-- coding-practice:start -->
- [[Coding/Problems/LeetCode/LeetCode_0994_Rotting_Oranges|994. Rotting Oranges]]
<!-- coding-practice:end -->
```

## Data ownership and stable IDs

**Generate or update pattern notes** reads problem files and refreshes generated lists. **Manage patterns and sub-patterns** can also edit classification properties and link targets after explicit confirmation. Neither command changes ratings, review dates, suspension status, queue order, or problem IDs.

| Location | Contents | Write boundaries |
| --- | --- | --- |
| Problem Markdown | Personal labels in `patterns` and `subpatterns`, plus explicit assignments and splits in `cp_group_overrides` | Generation leaves files untouched. Management changes only confirmed classification values and resolved link targets. Preserve formatting, comments, property order, code, and prose. |
| Bundled catalog | Initial tags in `catalog/problems.json`, interview classifications in `catalog/interview.json`, and Design cross-listings in `catalog/design.json` | Ship fixed IDs and English defaults. Vault-specific renames never modify the bundled files. |
| Pattern Markdown | Stable IDs, local names, former names, grouping mode, personal notes, and generated lists | Keep classification definitions in managed frontmatter. Generation appends missing sections and refreshes marked lists. Management can change definitions, paths, and headings. |
| Plugin `data.json` | Settings, pattern destination and grouping per library, daily queues, and the current selection | No classification or problem membership copies. Rebuild the name index from Markdown and the catalog on startup. |

Use one managed Pattern directory per problem root. The example shows logical fields. The implementation stores them inside a single `cp_pattern` object to isolate managed properties. Each page owns its pattern and lists its child definitions in frontmatter. The following abbreviated example shows the result of the two renames above.

```yaml
pattern_id: graph
pattern_name: Graph Algorithms
former_names: [Graph]
subpatterns:
  - id: graph.grid-search
    name: Flood Fill
    former_names: [Grid Search and Connected Components]
  - id: graph.multi-source-bfs
    name: Multi-Source BFS
```

- Treat IDs as opaque. Never derive an ID from a new heading, path, or parent. A move changes the owning page and keeps the child ID. Generate unique IDs for custom items. A merge retains a redirect from the retired ID to the survivor.
- Resolve a classification by explicit link or stable ID first, then by an unambiguous name within its parent. Account for former names when matching bundled defaults. Block collisions with current or former names in the same scope. Allow the same child name under different parents.
- Resolve local names before catalog defaults for generation, future imports, library search, filters, and practice cards. Reuse classification IDs for grouping and rotation in `src/model.ts` and `src/interview.ts`. A name-only change must preserve group membership, tie-breaking, and pending selections. Structural changes can affect future picks, which the manager must preview.
- When a user manually changes a file name or heading, surface the mismatch and offer a reviewed rename. Never silently recreate the old page or infer a merge from a text match.

For example, #200 starts with the following properties. Generating pattern notes requires no migration.

```yaml
problem_id: "leetcode:200"
patterns: ["Graph"]
subpatterns: ["DFS", "BFS", "DSU"]
```

## Grouping rules

Include every uniquely identified LeetCode note in the current problem folder, including suspended and unpracticed problems. Ignore the current list, filters, and daily queue. Omit catalog entries without a matching note. Pattern pages have no `problem_id` and never enter the practice queue.

1. **Use note classifications.** Keep explicit parent and child relationships. Use **Uncategorized** within a pattern for a problem with no sub-pattern. Show problems with no parent in the preview for review.
2. **Use interview sub-patterns.** For a single-parent note matching its bundled defaults after resolving IDs and former names, use the interview classification from `interviewEntry` with its current local name. Display technique tags after the problem link when they add information. Preserve custom classifications, explicit links, multiple parents, and additional LeetCode problems. When the source is uncertain, prefer the note and flag the difference in the preview.
3. **Resolve multiple parents.** Treat Tree / DFS and Graph / DFS as separate groups. Never assign every sub-pattern to every parent. If a plain text label is ambiguous, show the plugin's first-parent interpretation for confirmation. Keep any remaining parent under its own **Uncategorized** heading.
4. **Include LeetCode Design.** In interview mode, add the secondary Design groups from `designSkill`. For example, #981 appears under **Lower and Upper Bounds** in Binary Search and **Versioned Queries** in Design. In note mode, use only the note's classifications. Deduplicate by ID within each section and sort by problem number. Every occurrence links to the same note and rating history.

The 607 bundled problems have 17 primary patterns and 158 primary pattern/sub-pattern pairs. Including 11 Design cross-listings yields 161 pairs and 40 distinct Design problems. The actual output depends on imported notes and personal classifications. Among the original 250 notes, 18 have default patterns that omit the interview pattern, 3 have multiple parents, and 32 lack a sub-pattern. The preview should surface these cases. For example, #121 has **Sliding Window** in the original tags and **Greedy** in the interview catalog.

## Safe changes and recovery

### Management operations

1. **Validate the entire change.** Check the full index, mapped fields, duplicate IDs, ambiguous parents, name collisions, and destination paths. Include inbound links from outside the problem folder. Block the operation if any required edit is unresolved or a target already exists. Show the affected paths and how to resolve each conflict.
2. **Edit precise references.** Resolve wiki links, Markdown links, embeds, and heading fragments in the source note's context. Preserve custom link text and aliases. Never replace matching words in prose, code blocks, examples, or another parent's classifications. Test with Obsidian's automatic link updates both enabled and disabled. Include every automatic edit in the preview and prevent duplicate rewrites.
3. **Back up and recheck.** After confirmation, save the original paths and exact contents of affected files, plus a list of new paths, in a recoverable vault-local backup outside the indexed folders. Recheck each file against the preview before writing. A stale preview requires a new review.
4. **Verify or recover.** Track completed edits, rebuild the index, resolve updated links, and compare memberships and practice state with the preview. On interruption or failure, stop further edits and offer to restore the recorded files. Also offer **Undo last classification change** after success. If a file has since changed, show a conflict and preserve the newer content. Verify recovery after a restart.

### Generating and refreshing lists

1. **Preview before writing.** Show the destination, grouping mode, added and removed problems per page, classification differences, unresolved labels, and a text diff. Cancellation creates no files or folders. Keep output inside the vault and separate from the problem folder. Map `Heap / Priority Queue` to `Heap - Priority Queue.md`, retaining the original page heading. Reject path traversal, reserved names, and collisions after case folding or normalization. Leave unrelated files untouched.
2. **Limit changes to managed content.** Each marker pair carries a stable group ID and a digest of the last generated list. Append new sections at the end and add their definitions to managed frontmatter. Preserve existing headings, user properties, prose, code blocks, section order, and line endings. Never remove pages or sections automatically.
3. **Detect conflicts.** Ignore markers in code blocks. Skip a page if a list was edited manually, markers are missing or malformed, headings disagree with group IDs, groups are duplicated, or the selected mode differs from the page mode. Recheck inputs and destination contents at write time using Obsidian's file processing API. Require a new preview after concurrent changes.
4. **Prevent accidental removals.** Block affected removals while indexing is incomplete, a read has failed, or identities or group assignments are unresolved. An empty vault produces no writes. Check existing generated pages as well as current groups. When the last problem leaves a group, explicitly preview the proposed empty list and preserve the user's notes. Report every completed and failed path after a partial write.
5. **Make refresh repeatable.** Build links from actual vault paths, including moved files and duplicate titles. A second run with the same inputs must report zero changes and write nothing.

## Delivery and acceptance

| Phase | Deliverable | Acceptance criteria |
| --- | --- | --- |
| P0.1 · Identity and preview | Add fixed catalog IDs, local name resolution, and a shared preview for both commands. Reuse the current library index. | Compare both modes for #200, #695, and #994. Flag #121 and #75 for review. Verify both #981 links point to one file. Cancel without writing. |
| P0.2 · Generate and refresh | Implement path checks, English templates, managed definitions, and list updates. | Move a problem, change its classification, and empty a section. Repeat with zero changes. Verify problem files and personal notes in any language remain byte-identical. |
| P0.3 · Create and rename | Add the manager to the library and register both commands in `src/main.ts`. Implement scoped property edits, link updates, conflict checks, backups, and undo. | Create an empty parent and child, then assign a problem. Run the two example renames. Rename Graph / DFS without affecting Tree / DFS. Test collisions, mapped fields, undo, and interruption after a partial write. |
| P0.4 · Release checks | Add automated tests, user documentation, and recovery instructions. Test an empty vault, the sample, a full import, and a disposable history copy. | Restart, regenerate, and reimport after a rename. Verify local names persist, filters work, 40 Design problems remain, and ratings, review dates, queue order, and next picks match the pre-rename baseline. Restore the backup and compare original paths and bytes. |
| P1 · Reorganize | Add move, merge, and guarded deletion. | Move a section with personal notes, merge overlapping lists, verify redirects, and reject deletion of referenced or nonempty items. Undo each successful operation. |
| P2 · Split | Add problem-by-problem assignment to multiple destinations. | Account for every source problem, resolve overlaps explicitly, and verify the original summary survives. |

Use Node.js 24 and run `npm ci`, `npm run verify`, and `git diff --exit-code -- styles.css`. Check reading view and link navigation in Obsidian. Test malformed markers, concurrent edits, interrupted writes, and cross-platform file names. Link the implementation PR to its issue and record the tested commit, results, manual checks, and upgrade impact. Obtain independent review and passing Linux, macOS, and Windows checks on the final commit.

The first release excludes background synchronization, automatic summaries, edits inferred from generated lists, and changes to scheduling rules. Automatically adding new backlinks to every problem or migrating technique labels into a new field would require a separate review.

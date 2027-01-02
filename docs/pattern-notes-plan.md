# LeetCode Pattern Notes Development Plan

**Draft for review** · Based on [PR #101](https://github.com/daniellaah/ObsidianCodingPractice/pull/101) at `cc883e1`. The proposed generation command has not been implemented.

Open `Graph.md` to review your own explanations of graph problems, then follow a link to practice a specific problem. When you move a problem or change its classification, refresh the lists without losing your notes.

## Decisions for review

| Decision | Recommendation | Example |
| --- | --- | --- |
| How should problems be grouped? | Default to interview sub-patterns. Offer **Use note classifications** for a directory organized by personal tags. | #200 appears once under **Grid Search and Connected Components** by default. With note classifications, it appears under DFS, BFS, and DSU. |
| Where should classifications live? | Keep personal classifications in each problem's Markdown properties. Use the bundled catalog for suggested groupings. | Editing a problem note changes its grouping on the next refresh. There is no second copy of personal classifications in plugin data. |
| When should pages change? | Run **Generate or update pattern notes**, review a preview, then confirm. | Opening the vault, editing a note, or recording a rating never triggers a write to a pattern page. |

**Language rule** — Use English for all generated content, including file names, headings, sub-pattern names, prompts, link labels, placeholders, and diagnostics. Leave personal notes in their original language. Never translate or rewrite user-authored text. If a custom label needs an English display name, request one in the preview and preserve the original property. Use the real file path as the link target even when its name is in another language.

The [English sub-pattern list](pattern-notes-labels.md) covers all 161 groups, with a problem count and an example for each. The bundled catalog currently contains Chinese skill labels. During implementation, use the reviewed English names for new imports and generated headings. Keep the same problem IDs, group memberships, and Design cross-listings. For previously imported notes, show proposed English display names in the preview and leave the original files unchanged.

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

## Data ownership

| Location | Contents | Generator access |
| --- | --- | --- |
| Problem Markdown | `problem_id`, title, personal classifications, `practice_log`, `next_review`, suspension status, and solutions | Read the ID, title, classifications, and path through the current index and property mappings. Leave every problem file unchanged. |
| Bundled catalog | Initial tags in `catalog/problems.json`, interview classifications in `catalog/interview.json`, and Design additions and cross-listings in `catalog/design.json` | Look up English labels by LeetCode number. |
| Pattern Markdown | Personal introduction, notes per sub-pattern, generated problem lists, generator version, pattern identity, and grouping mode | Create pages and append new sections. In existing sections, replace only the marked list contents. |
| Plugin `data.json` | Settings, daily queues, and the current selection | No writes. Personal classifications, summaries, problem links, and ratings remain available in Markdown without the plugin. |

For example, #200 already has the following properties. The first release requires no changes to them.

```yaml
problem_id: "leetcode:200"
patterns: ["Graph"]
subpatterns: ["DFS", "BFS", "DSU"]
```

## Grouping rules

Include every uniquely identified LeetCode note in the current problem folder, including suspended and unpracticed problems. Ignore the current list, filters, and daily queue. Omit catalog entries without a matching note. Pattern pages have no `problem_id` and never enter the practice queue.

1. **Use note classifications.** Keep explicit parent and child relationships. Use **Uncategorized** within a pattern for a problem with no sub-pattern. Show problems with no parent in the preview for review.
2. **Use interview sub-patterns.** For a single-parent note whose classification exactly matches its bundled defaults, use the `pattern` and `skill` from `interviewEntry`. Display technique tags after the problem link when they add information. Preserve custom classifications, explicit links, multiple parents, and additional LeetCode problems. When the source is uncertain, prefer the note and flag the difference in the preview.
3. **Resolve multiple parents.** Treat Tree / DFS and Graph / DFS as separate groups. Never assign every sub-pattern to every parent. If a plain text label is ambiguous, show the plugin's first-parent interpretation for confirmation. Keep any remaining parent under its own **Uncategorized** heading.
4. **Include LeetCode Design.** In interview mode, add the secondary Design groups from `designSkill`. For example, #981 appears under **Lower and Upper Bounds** in Binary Search and **Versioned Queries** in Design. In note mode, use only the note's classifications. Deduplicate by ID within each section and sort by problem number. Every occurrence links to the same note and rating history.

The 607 bundled problems have 17 primary patterns and 158 primary pattern/sub-pattern pairs. Including 11 Design cross-listings yields 161 pairs and 40 distinct Design problems. The actual output depends on imported notes and personal classifications. Among the original 250 notes, 18 have default patterns that omit the interview pattern, 3 have multiple parents, and 32 lack a sub-pattern. The preview should surface these cases. For example, #121 has **Sliding Window** in the original tags and **Greedy** in the interview catalog.

## Protecting personal notes

1. **Preview before writing.** Show the destination, grouping mode, added and removed problems per page, classification differences, unresolved labels, and a text diff. Cancellation creates no files or folders. Keep output inside the vault and separate from the problem folder. Map `Heap / Priority Queue` to `Heap - Priority Queue.md`, retaining the original page heading. Reject path traversal, reserved names, and collisions after case folding or normalization. Leave unrelated files untouched.
2. **Limit changes to managed lists.** Each marker pair carries a stable group ID and a digest of the last generated list. Append new sections at the end. Preserve existing headings, frontmatter, prose, code blocks, section order, and line endings. Never remove pages or sections automatically.
3. **Detect conflicts.** Ignore markers in code blocks. Skip a page if a list was edited manually, markers are missing or malformed, headings disagree with group IDs, groups are duplicated, or the selected mode differs from the page mode. Recheck inputs and destination contents at write time using Obsidian's file processing API. Require a new preview after concurrent changes.
4. **Prevent accidental removals.** Block affected removals while indexing is incomplete, a read has failed, or identities or group assignments are unresolved. An empty vault produces no writes. Check existing generated pages as well as current groups. When the last problem leaves a group, explicitly preview the proposed empty list and preserve the user's notes. Report every completed and failed path after a partial write.
5. **Make refresh repeatable.** Build links from actual vault paths, including moved files and duplicate titles. A second run with the same inputs must report zero changes and write nothing.

## Delivery and acceptance

| Phase | Deliverable | Acceptance criteria |
| --- | --- | --- |
| 1. Read-only preview | Reuse `src/model.ts`, `src/interview.ts`, and the current library index. Keep grouping and diff logic independent of the UI. Register the command in `src/main.ts`. | Compare both modes for #200, #695, and #994. Flag #121 and #75 for review. Verify both #981 links point to one file. Cancel without writing. |
| 2. Create and refresh | Implement path checks, the English template, marker parsing, and updates limited to generated lists. | Follow each link, rename and move a problem, change its classifications, and empty a section. Confirm a repeat run changes nothing. Verify handwritten text in any language remains byte-identical and conflicted pages are skipped. |
| 3. Regression testing | Add automated tests, user documentation, and recovery instructions. | Test an empty vault, the three-problem example, a full import, and a disposable copy with ratings. Verify all 40 Design problems, English generated output, and unchanged problem files, queues, and settings. |
| Separate future review | Consider links from problems to headings such as `[[Coding/Patterns/Graph#Grid Search and Connected Components|Grid Search and Connected Components]]` and a dedicated `techniques` field. | Verify property mapping, filters, and scheduling before proposing a per-note preview, backup, migration, and rollback process. |

Use Node.js 24 and run `npm ci`, `npm run verify`, and `git diff --exit-code -- styles.css`. Check reading view and link navigation in Obsidian. Test malformed markers, concurrent edits, interrupted writes, and cross-platform file names. Link the implementation PR to its issue and record the tested commit, results, manual checks, and upgrade impact. Obtain independent review and passing Linux, macOS, and Windows checks on the final commit.

The first release excludes background synchronization, automatic summaries, reverse updates from generated lists to problem notes, and scheduling changes.

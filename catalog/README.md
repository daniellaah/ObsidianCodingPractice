# Starter catalog

The algorithm catalog contains 607 unique LeetCode IDs. `interview.json` supplies a primary pattern and skill for the original 600 IDs, list memberships and company names. It adds title, slug and difficulty for the 350 references outside the original catalog. No ratings or practice history are bundled.

**LeetCode Hot** (240 problems) includes each problem found in at least five distinct companies’ six-month lists in the [12 July 2026 snapshot by Snehasish Roy](https://github.com/snehasishroy/leetcode-companywise-interview-questions/tree/e095c259cfd036e3ddb6886e84d7075c2faac477). The count measures breadth across 208 `six-months.csv` files. Zero means this snapshot has no matching entry. Company counts do not predict the odds of a particular interview question. A personal tag can match a company filter without changing the count.

**LeetCode Core** (412 problems) combines LeetCode Hot, NeetCode 250, [Top Interview 150](https://leetcode.com/studyplan/top-interview-150/), [LeetCode 75](https://leetcode.com/studyplan/leetcode-75/) and [Hot 100](https://leetcode.com/studyplan/top-100-liked/), counting each problem once. These two interview scopes are computed by ID. The remaining 195 problems are available in **LeetCode All**, which includes every LeetCode note in the DSA library. **LeetCode 100** and **LeetCode 150** refer to Hot 100 and Top Interview 150 respectively.

**LeetCode Design** is a curated set of 40 data structure and stateful API exercises across 16 skills. It combines 22 original Design problems with 11 cross-listed problems and seven new references in `design.json`. The cross-listed IDs keep their primary techniques in other plans. Design overlaps Core by 29 problems and Hot by 17. Each addition appears in two to four companies in the same snapshot.

| New reference | Skill |
| --- | --- |
| [346. Moving Average from Data Stream](https://leetcode.com/problems/moving-average-from-data-stream/) | Sliding window |
| [432. All O’one Data Structure](https://leetcode.com/problems/all-oone-data-structure/) | Frequency buckets |
| [588. Design In-Memory File System](https://leetcode.com/problems/design-in-memory-file-system/) | Path indexing |
| [642. Design Search Autocomplete System](https://leetcode.com/problems/design-search-autocomplete-system/) | Prefix ranking |
| [1244. Design A Leaderboard](https://leetcode.com/problems/design-a-leaderboard/) | Top scores |
| [1396. Design Underground System](https://leetcode.com/problems/design-underground-system/) | Route aggregates |
| [1472. Design Browser History](https://leetcode.com/problems/design-browser-history/) | Navigation and branching history |

`problems.json` is an offline snapshot of 250 LeetCode references. Membership in the three NeetCode lists uses the note’s `problem_sets` property. The records contain a numeric platform ID, title, canonical URL, difficulty, list names and study classifications. Sub-patterns are the maintainer's study labels. Personal notes, ratings, problem statements, editorials, videos and solutions are excluded.

The Blind 75 list originated with Yangshun Tay. The plugin follows the edition published by NeetCode, which also created the NeetCode 150 and NeetCode 250 lists. On 2026-11-28 we compared every member URL and difficulty in the three snapshots with the corresponding public study page. CI verifies the counts and hashes of the sorted URL sets so changes require a deliberate snapshot update. [Blind 75](https://www.techinterviewhandbook.org/best-practice-questions/) · [Blind 75 on NeetCode](https://neetcode.io/practice/practice/blind75) · [NeetCode 150](https://neetcode.io/practice/practice/neetcode150) · [NeetCode 250](https://neetcode.io/practice/practice/neetcode250)

This catalog was compiled from the maintainer's problem references. For overlapping records we also checked the public metadata in the NeetCode maintainers' MIT-licensed repository. The pinned dataset confirmed 234 numeric IDs. We checked the other 16 directly against LeetCode’s question metadata by canonical slug. The NeetCode repository’s copyright and permission notice are included here and in the plugin bundle. The repository license covers the material from that repository. The linked platforms retain their respective names and content. [Pinned metadata](https://github.com/neetcode-gh/leetcode/blob/2736633bf3d8a81115b10f299306be91cf822f39/.problemSiteData.json) · [Upstream notice](NEETCODE-LICENSE)

## Deep-ML

`deep-ml.json` contains 75 references to [Deep-ML](https://www.deep-ml.com/problems). We checked numbers, titles and difficulties against the [public directory](https://api.deep-ml.com/list-problems) on 2026-12-26. Build links as `https://www.deep-ml.com/problems/{number}`. ML Core 30, ML Coding 60 and LLM Coding 20 are our selections and study classifications. The 30 core problems are part of the 60, and five of the 20 LLM problems also belong to the 60.

Deep-ML hosts the problem statements, examples, starter code, tests and solutions. Those materials are excluded from the plugin. See the [Deep-ML repository license](https://github.com/Open-Deep-ML/DML-OpenProblem/blob/main/LICENSE) for terms on use of upstream materials.

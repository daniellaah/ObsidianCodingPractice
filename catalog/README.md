# Starter catalog

`problems.json` is an offline snapshot of 250 LeetCode references. A note belongs to every matching list through its `problem_sets` property. The records contain a numeric platform ID, title, canonical URL, difficulty, list names and study classifications. Sub-patterns are the maintainer's study labels. Personal notes, ratings, problem statements, editorials, videos and solutions are excluded.

The Blind 75 list originated with Yangshun Tay. The plugin follows the edition published by NeetCode, which also created the NeetCode 150 and NeetCode 250 lists. On 2026-11-28 we compared every member URL and difficulty in the three snapshots with the corresponding public study page. CI verifies the counts and hashes of the sorted URL sets so changes require a deliberate snapshot update. [Blind 75](https://www.techinterviewhandbook.org/best-practice-questions/) · [Blind 75 on NeetCode](https://neetcode.io/practice/practice/blind75) · [NeetCode 150](https://neetcode.io/practice/practice/neetcode150) · [NeetCode 250](https://neetcode.io/practice/practice/neetcode250)

This catalog was compiled from the maintainer's problem references. For overlapping records we also checked the public metadata in the NeetCode maintainers' MIT-licensed repository. The pinned dataset confirmed 234 numeric IDs. We checked the other 16 directly against LeetCode’s question metadata by canonical slug. The NeetCode repository’s copyright and permission notice are included here and in the plugin bundle. The repository license covers the material from that repository. The linked platforms retain their respective names and content. [Pinned metadata](https://github.com/neetcode-gh/leetcode/blob/2736633bf3d8a81115b10f299306be91cf822f39/.problemSiteData.json) · [Upstream notice](NEETCODE-LICENSE)

## Deep-ML

`deep-ml.json` contains 75 references to [Deep-ML](https://www.deep-ml.com/problems). We checked numbers, titles and difficulties against the [public directory](https://api.deep-ml.com/list-problems) on 2026-12-26. Build links as `https://www.deep-ml.com/problems/{number}`. ML Core 30, ML Coding 60 and LLM Coding 20 are our selections and study classifications. The 30 core problems are part of the 60, and five of the 20 LLM problems also belong to the 60.

Deep-ML hosts the problem statements, examples, starter code, tests and solutions. Those materials are excluded from the plugin. See the [Deep-ML repository license](https://github.com/Open-Deep-ML/DML-OpenProblem/blob/main/LICENSE) for terms on use of upstream materials.

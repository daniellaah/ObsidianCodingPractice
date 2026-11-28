# Coding Practice for Obsidian

Import Blind 75, NeetCode 150 and NeetCode 250 together. The lists share 250 Markdown notes, one per problem. Rate an attempt in your daily queue and the workbench schedules your next review.

[Install from the Obsidian community directory](https://community.obsidian.md/plugins/coding-practice) · [中文使用指南](#中文使用指南)

![The Coding Practice library in Obsidian after importing all three study lists](docs/starter-library.png)

Available in English and Chinese on Obsidian desktop 1.10.3 or later.

## Quick start

1. In Obsidian, open **Settings → Community plugins → Browse** and search for **Coding Practice** by Bo Gao. Select **Install**, then **Enable**. You can also open the install dialog from the [community directory](https://community.obsidian.md/plugins/coding-practice).
2. Open **Coding Practice: Open practice workbench** from the command palette, or click the code icon in the ribbon. Check the destination folder and select **Import 250 problems**. This one-time action works offline and creates Blind 75, NeetCode 150 and NeetCode 250 together. New vaults use `Coding/Problems`.
3. Open the first problem, practice, then select **Good** or press **3**. Your rating is saved in the note's `practice_log`. Select **Undo** to reverse the rating. From **Library → Add problem** you can add another problem by URL.
4. Before upgrading, back up the problem folder and the plugin's `data.json`. This preserves both your notes and queue preferences. Reinstalling an earlier bundle alone cannot restore edits made to notes.

**Network and storage.** Import, review and scheduling run locally. Adding a new LeetCode URL sends its problem slug to LeetCode's GraphQL service to retrieve the number, title and difficulty. Opening an original problem opens its website. FastPrep creation uses the title you enter. The plugin reads note bodies for legacy rating migration and interview-source metadata. Ratings, scheduling fields and list memberships live in Markdown. The vault's plugin data file stores settings and daily queue choices.

**License and sources.** The plugin code is MIT licensed. The distributed JavaScript contains notices for its bundled dependencies. The catalog documents the sources of the three study lists. [License](LICENSE) · [Catalog and attribution](catalog/README.md)

## 中文使用指南

在 Obsidian 里打开一道题，完成练习后直接评级。插件把评级记入题目笔记的 `practice_log` 属性，并据此安排下一次复习。笔记正文保留你和 AI 陪练写下的内容。插件读取旧版评级和面试来源，写入练习数据时只更新笔记属性。当前版本支持 Obsidian 1.10.3 及以上的桌面版。

## 开始练习

在 Obsidian 的 **设置 → 第三方插件 → 浏览** 中搜索 **Coding Practice**，选择 Bo Gao 发布的插件，点击 **安装** 并 **启用**。也可以从[社区目录](https://community.obsidian.md/plugins/coding-practice)打开安装页。

1. 安装并启用插件，打开空工作台，点击 **导入 250 道题**。插件会在题库目录里一次建立 Blind 75、NeetCode 150、NeetCode 250 的全部题目，重合题共用一篇笔记。导入可离线完成，每日练习仍按你的配额安排。新安装默认目录为 `Coding/Problems`；已配置的目录或已有的旧默认目录会继续使用，可在导入前通过设置更换。已有题库或导入中断时，可运行命令 **导入全部三个内置题单** 补齐缺少的题目和题单标签。之后用 **新增题目** 按链接扩充题库。
2. 用命令 **打开练习工作台**、功能区的代码图标或状态栏的剩余题数打开工作台。练习页默认收起队列，直接打开今日首道待练题。顶部显示当天进度，点击「练习队列」会在卡片位置显示队列，可换题、调序或跳过，点「返回练习」继续当前题。卡片显示来源、题号和题名。点击 **在 LeetCode 练习**（或其他来源的原题链接）前往练习平台，返回工作台继续当前题。通过 **打开笔记** 在对应 Markdown 中记录思路和反馈，也可以让 Agent 整理进去。无外链时，打开笔记是主操作。
3. 点击 **重来、吃力、良好、轻松**，也可以按 **1–4**。保存成功后进入下一题，卡片下方显示刚才的评级及实际复习间隔，点击 **撤销** 可回到刚评的题。完成最后一题后可查看活动或继续选题。
4. 工作台顶部的 **题库** 可在全部、LeetCode、Blind 75、NeetCode 150 和 NeetCode 250 间切换。覆盖率按所选题单统计；搜索和 Pattern、Sub-pattern、公司、面试阶段、难度、复习状态筛选只影响结果列表。点击题名打开笔记。点击行内的 **加入** 即可入队，也可右键或聚焦题名后按 Shift+F10 打开操作菜单。题库随 Obsidian 中的题目笔记自动更新。**活动** 显示年度练习日历、连续天数和按日评级记录。
5. 在题库页点 **新增题目**，或使用命令 **按链接新增题目**。LeetCode 自动查题号和标题，FastPrep 新题需要填写标题。题目笔记的右键菜单可以评级或加入今天。

工作台获得焦点时，按 `J/K` 或上下方向键切题，`1`–`4` 依次评为重来、吃力、良好、轻松，`C` 复制练习提示词，`O` 打开原题。在搜索框等输入框中输入时按键交给输入框。拖动行或按 `Alt + ↑/↓` 调整待练顺序。命令「打开下一题」也沿调整后的顺序。队列顺序保存到本练习日结束。从题库、活动或状态栏返回已打开的工作台，会继续当前题。关闭工作台后重新创建视图，会从队首开始。

今日待练队列清空后，点击卡片中央的 **＋ 追加练习**，输入希望加入的题数（默认 1 道）。弹窗按今天已生效的题单、选题策略和排列方式预览题目。每批按每日新题与复习题上限的比例分配；某类不足时可由另一已启用类别补足，只追加实际可选的题。每日上限为 0 的类别停用。确认后题目作为今日手动加题入队。

右键待练题选 **今天跳过**，当天少练一道。要恢复它，点击通知中的 **撤销**，或展开左栏 **今天已跳过** 并点 **恢复**。跳过只在本练习日生效，评级和复习日期仍由 `practice_log` 决定。

打开 **设置 → Coding Practice → 每日出题规则**，先选 **每日练习范围**（全部、Blind 75、NeetCode 150 或 NeetCode 250），再选 **选题模式** 和每日上限。所选范围用于自动复习、自动新题和空队列中的「追加练习」。题库页可独立浏览，也可手动将其他题单的题加入今天。任一上限设为 0 即停用该类自动出题。

默认模式为 **分别设置复习和新题**。

- **新题**从未评级的题中选取。默认按 Sub-pattern 轮换，也可按 Pattern 轮换、按题库顺序或由易到难。轮换时优先覆盖从未练过或最久未练的组，同题只出现一次，未分组题用于补足名额。
- **复习题**从今天到期及已逾期的题中选取。默认逾期最久优先，也可优先上次评级最低或最久未练的题目。

选择 **每日 Pattern 轮换** 后，第一个复习名额留给范围内到期最久的题。其余复习优先选今天覆盖次数最少的 Pattern，再按题单内上次实际练习日期挑最久没练的组。组内按到期日期选，重复同组时优先换 Sub-pattern。新题沿用同一份覆盖次数，从当天覆盖少、从未练过或最久未练的 Pattern 选取。今日已完成和手动加入的题均计入当天覆盖；跳过的题保留空位。未分组题可补足名额。

两种模式下，**排列方式**均可选先复习后新题（默认）、先新题后复习，或每 1–10 道复习题穿插 1 道新题。一类题用完后继续另一类。当天已完成的自动题计入上限和穿插进度。

默认上限为每天 10 道复习题和 2 道新题，按本地日历日统计。当天切换题单时，已用的每日名额继续计数。改完多项每日规则后，点击 **保存规则**。默认选项 **明天生效** 会在下一个本地日历日启用整套规则，关闭再打开 Obsidian 也有效。选择 **立即生效** 前，弹窗会显示当前待练队列将移出、加入的题数，以及是否会清除手动排序。点击 **取消** 可返回继续编辑。立即应用后，已完成和已跳过的记录保留，手动加题排在队尾且单独计数。暂停会把题移出待练列表，恢复后按原记录排期。

## 记录与排期

排期和笔记内容分开管理：

| | 排期 | 内容 |
| --- | --- | --- |
| 触发 | 在插件里点评级（按钮、`1`–`4`、命令或右键菜单） | 你手写，或让 Agent 整理 |
| 记录 | 题目属性 `practice_log`，每次评级一条 | 正文的任意章节，格式随意 |
| 写入者 | 只有插件 | 你和 Agent |

每次评级在 `practice_log` 末尾追加一条 `日期 时间 评级`，正文保持不变。练习提示词会请 Agent 只整理正文、不动属性。正文里写了日期或 `Rating` 也不影响排期。

```yaml
practice_log:
  - 2026-11-20 21:14 good
  - 2026-11-27 10:35 hard fsrs=0.812345
```

条目后可带两个标记：`backfill` 表示补录的旧练习，计入次数和活动但不参与排期；`fsrs=…` 是评级前的 FSRS 预测，供试算使用。忘了评级时，当天补点即可；补前几天的练习需手动在 `practice_log` 中加一条。

| 评级 | 回到卡片时如何选择 | 下次间隔 |
| --- | --- | --- |
| 重来（again） | 没做出，或用到了关键提示 | 1 天 |
| 吃力（hard） | 独立做出，中途明显卡顿 | 3 天 |
| 良好（good） | 独立做出，能解释思路 | 有效记忆天数的 2 倍，至少 7 天 |
| 轻松（easy） | 独立写出并流畅讲解 | 有效记忆天数的 3 倍，至少 14 天 |

沿用已有算法，最长间隔 180 天。同一天评了多次时，以最后一次为准，每一次仍计入练习次数。提前复习按实际经过天数计算。延后复习时，超过原间隔的天数只计一半，有效记忆天数最多为原间隔的两倍。

工作台的 **活动 → FSRS 试算** 可比较两套规则的到期题量、跨日独立完成率和平均预测。试算使用 FSRS-6 的默认权重、90% 目标保持率和 1–180 天间隔。每次跨日评级时，插件根据此前的练习日计算预测，并写在本次 `practice_log` 条目的 `fsrs=` 中。旧评级只用于回放，撤销评级会一起撤销对应的预测。

插件将 `last_practiced`、`next_review`、`review_interval`、`practice_count`、`practice_status` 写入属性。它们都由 `practice_log` 算出，供其他工具查询。评级、手动编辑 `practice_log` 和重新打开 Vault 都会更新需要修正的值。**由记录重算属性** 可手动重建。状态值为 `new`、`learning`、`reviewing`、`stable`。最近一次参与排期的评级为 again 或 hard 时进入学习中，复习间隔达到阈值时进入稳固，默认 30 天。

设置里可以修改字段映射、配额、稳固阈值、语言和两种陪练提示词。映射指定从哪一个属性读取或向哪一个属性写入。

### 从旧版升级

切换题库、重新打开 Vault 或加入旧笔记时，插件逐篇检查。若笔记缺少 `practice_log`，且正文的 `# Practice History` 下含有可识别的旧评级，插件会复制这些评级，保留日期、补录标记、FSRS 预测和原正文。已有 `practice_log` 的笔记继续以属性为准，包括明确设置的空列表。正文和属性里各有记录时，可逐条核对后手动补入缺少的评级。写入失败会提示文件路径，可在修正后运行 **由记录重算属性** 或重开 Vault 重试。

练习记录原先只有一行文本时，首次追加会将它和新评级一起保存为列表。异常结构会提示检查原属性。

在题库页的 **需检查的题目笔记** 中，可打开题号缺失、原题链接与题号不符或身份重复的文件。原题链接能唯一确定正确题号时，点击 **确认修复为** 即可保留原笔记并恢复关联。若两篇笔记是同一道题的副本，将归档副本移出题库目录即可恢复排期。冲突解决前，其余题目仍可正常练习。

旧版的练习侧边栏和 `Coding Practice.base` 生成命令已移除，已生成的 Base 文件不会被删除。

## 数据存储

每道题的评级记录（`practice_log`）和暂停状态保存在题目笔记的属性中，练习内容保存在正文中。插件会为新增或编辑过的题目补齐可从 `practice_log` 重算的属性。设置、当日手动加题、跳过名单和队列顺序保存在 Vault 的 `.obsidian/plugins/coding-practice/data.json`。

## 开发与部署

日常贡献、版本 PR、发布标签和升级验收步骤见[维护指南](CONTRIBUTING.md)。

使用 Node.js 24。手动安装时，从同一 GitHub Release 下载 `main.js`、`manifest.json` 和 `styles.css`，放入 Vault 的 `.obsidian/plugins/coding-practice/`，重启 Obsidian 并启用插件。开发部署脚本会复制这三个文件；若目标 Vault 的 Git 规则忽略插件的 `data.json`，脚本还会在目标 Vault 的 `.gitignore` 追加一条例外规则。[Release 下载](https://github.com/daniellaah/ObsidianCodingPractice/releases)

```sh
npm ci
npm run verify
node deploy.mjs /path/to/vault
```

Coss UI 控件基于 Base UI，使用 Obsidian 主题变量。组件源码位于 `src/ui/`。修改 `src/plugin.css` 后运行构建，生成的样式随插件加载。已安装的 Vault 可在 Obsidian 中重新加载 Coding Practice。插件 ID 为 `coding-practice`，部署文件为 `main.js`、`manifest.json`、`styles.css`。

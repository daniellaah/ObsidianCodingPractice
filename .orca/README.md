# 在项目群派工

从本机安装目录 `~/Library/Application Support/<仓库名>-Orca` 执行以下命令。参数 N 为工单号，ROLE 为 build 或 review。保持 Orca 运行，Mac 醒着。

- 需求审查使用 `python3 -B selection.py issue-key N` 计算摘要；按项目规则发表带理由的新评论。项目经理检查后打标。
- 收到维护者对当单的「现在跑」后，项目经理执行 `python3 -B start_window.py allow-now N`。查看窗口用 `start_window.py status`。
- 每个群 bot 在自己的回合用 `python3 -B bot_queue.py claim ROLE --issue N` 领取，定时调度可省略编号。退出码 1 表示无可接工单。成功后只处理返回的工单、分支与版本，保留 TOKEN 在本机。
- 开发在独立工作树执行 npm ci、提交候选，然后 `python3 -B bot_queue.py test build N TOKEN /absolute/worktree`。按已审核工单和本仓配置选择检查；凭据列出执行的命令和工单摘要。凭据为安装目录中的 `verified-<SHA>.txt`。推送或发布 review 前执行 `python3 -B bot_queue.py verify ROLE N TOKEN`，复查远端 head。PR 的评论格式见 docs/agent-workflow.md。
- 提交结果后运行 `python3 -B bot_queue.py finish ROLE N TOKEN`。如任务中断，恢复原领取记录；项目经理确认原会话已停止后可执行 `release ROLE N TOKEN`。需暂停可撤销 agent-ready 或加 orca-blocked。

## 安装、暂停和检查

使用维护者的 obsidian-plugin-workflow 模板仓库中与本插件配套的版本。在插件 checkout 运行以下命令，TEMPLATE 指向该模板的本地 checkout。日常接单只依赖已安装的脚本和本仓库文档。

```sh
python3 -B "$TEMPLATE/bootstrap.py" check "$PWD"
python3 -B "$TEMPLATE/host.py" install "$PWD"
python3 -B "$TEMPLATE/host.py" enable "$PWD"
python3 -B "$TEMPLATE/host.py" status "$PWD"
```

暂停两项计划用 host.py pause。重装前核对当前活动工单，保留已有领取记录和验证凭据。安装器只复制已知的执行脚本及项目参数；各角色的模型由 Orca 管理。

对分级工单，审查执行 verify review 时还会返回 verification。只有 verified 可记录 PASS；missing 应报告缺少当前工单和提交的凭据。

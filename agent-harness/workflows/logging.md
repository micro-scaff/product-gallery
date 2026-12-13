# 任务记录与恢复

`main` 在已授权实施的首批改动前建立或恢复任务。根会话代编排时使用同一任务。工作区只有一个 Git 根，模块路径及相应验证目录写在工单和回执里。

## 操作入口

从仓库根执行，`run_id` 使用任务开立返回的 ID。

```bash
printf '%s\n' '{"title":"修正商品列表空态","route":"Short"}' | python3 -B agent-harness/scripts/run-log.py open
python3 -B agent-harness/scripts/run-log.py list
python3 -B agent-harness/scripts/run-log.py show "$run_id"
python3 -B agent-harness/scripts/run-log.py resume "$run_id"
python3 -B agent-harness/scripts/run-log.py record "$run_id" < "$event_file"
```

`record` 从标准输入读取单个 JSON 对象。按实际阶段使用 `stage`、`dispatch`、`receipt`、`change`、`document` 和 `finish`。例如记录阶段文档可传入 `{"type":"document","name":"verification","content":"测试结果与证据摘要"}`。工单保存目标、输入、可写路径和验收项。回执说明改动、命令、实际结果和待办。

## 留存与接续

- `log/runs/<任务 ID>/ledger.jsonl` 为事件账本，`work-orders/` 和 `docs/` 为派生记录。脚本按任务加锁提交事件，从账本恢复派生视图。接续时核对工作区与未完工单，再重跑受影响验收。
- 明确 ID 时按该 ID 恢复。没有 ID 时先列出候选，唯一任务可直接接续。多个候选由根会话按[需求澄清流程](development.md#需求澄清)交互确认。
- Short 保留方案或计划、验收和交付摘要。Standard 补充设计、工单、用例、审查及复验。技术方案正文归档于[技术方案目录](../../docs/design/README.md)，任务设计记录保留摘要和正文的相对链接。
- 验收记录位于 `log/runs/<任务 ID>/docs/verification.md`。按验收项记录执行目录、命令或操作、结果、脱敏证据及未验证原因。工单和本地日志按任务产生，可复用结论放入[维护记录](../../log/reference/README.md)。凭据和原始会话输出留在各自来源。

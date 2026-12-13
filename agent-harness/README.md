# Product Gallery Agent Harness

[根协作说明](../AGENTS.md)索引项目规则、开发流程和测试入口。单 Git 根下的 Web 与 Server 分别按实际模块运行检查。

| 角色 | 工作 |
| --- | --- |
| [main](agents/main.md) | 分流、设计、派工和核对交付 |
| [web](agents/web.md) | 实现 Next.js 页面、请求和交互 |
| [server](agents/server.md) | 实现 Go API、服务和持久化 |
| [tester](agents/tester.md) | 设计覆盖并独立验证 |
| [reviewer](agents/reviewer.md) | 只读审查变更和回归风险 |

## 源文件与发布入口

角色以 `agents/<role>.md` 为源。文件开头依次为一级标题、单行调度描述及角色指令。同步器生成同名 `.codex/agents/<role>.toml`，使用生成标记识别受管角色。手写入口同名占位时须先处理冲突。

在项目根用 Python 3.9 或以上执行以下命令。

```bash
python3 -B agent-harness/scripts/sync-codex.py
python3 -B agent-harness/scripts/sync-codex.py --check
```

核对源文件与生成入口一起进入差异。同步清单和运行日志在 `log/compile/`，同步器按 UTC 日期写入执行记录。模板更新先用所选完整技能包的 `scripts/sync-template.py preview` 核对项目版本及逐项变更，应用后检查实际结果，通过验收后由模板脚本登记版本。

项目自编技能以 `agent-harness/skills/<skill-id>/` 为维护源并同步发布到 `.agents/skills/`。模板新增或改写的技能描述、正文、自编引用以及 `agents/openai.yaml` 中的 `display_name`、`short_description` 和 `default_prompt` 使用简体中文。技能 ID、命令、路径及技术标识符保留原样，原样复用的第三方技能及未改动的手写技能沿用原文。更新时核对文案、元数据、引用和发布入口，发现同名占位时先核对归属。

- [`mt-dev-configs`](../.agents/skills/mt-dev-configs/SKILL.md)原样复用同级 `micro-tools` 的 `902010f` 版本，该提交包含在 `@mt-kit/skills@1.0.1` 发布中。用于维护 MT 前端配置。
- [`ui-ux-pro-max`](../.agents/skills/ui-ux-pro-max/SKILL.md)原样复用同级 Flow Talk `971ac11` 的项目技能。用于需要独立设计依据的 Web 页面工作，项目已有视觉和组件规范继续适用。

## 任务记录与验收

从[开发流程](workflows/development.md)选择路线，从[测试与验收指南](../docs/testing/README.md)获取检查命令和前提。跨会话按[任务记录流程](workflows/logging.md)查看、恢复任务和核对实际验证证据。

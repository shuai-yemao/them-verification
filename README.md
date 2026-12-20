# THEM Verification

**当前版本 1.2.0** · [自动发布与恢复](docs/release.md)

补齐边界用例，分析静态告警与固件内存占用。

[安装](docs/installation.md) · [快速上手](docs/getting-started.md) · [技能清单](docs/skills.md) · [迁移](docs/migration.md) · [排障](docs/troubleshooting.md) · [开发](docs/development.md) · [更新记录](CHANGELOG.md) · [MIT 许可](LICENSE)

![功能示意 · 验证传感器数据解析](assets/previews/verification.png)

根据函数契约生成单元测试，结合静态检查报告和代码定位可能的缺陷。读取链接映射文件，解释 RAM 与 Flash 占用变化。整理系统测试文档，区分已执行的检查、未运行用例和待上板验证项。

## 在 Codex 中安装

首次添加正式市场，只需运行一次。已有旧版请先看[迁移表](docs/migration.md)。

```sh
codex plugin marketplace add shuai-yemao/them-verification --ref main
```

在「插件 → 浏览目录」搜索 **THEM Verification**，确认开发者 TNSH，选择「安装插件」。新建会话，选择该插件并试试下面的请求。

> 为这个函数设计正常、边界和异常输入用例，标明预期结果与未执行项。

用例表含输入、预期结果、执行状态和证据。没有测试日志时所有新用例均为未运行。

[查看 6 个技能及适用场景](docs/skills.md) · [更多示例](docs/getting-started.md)

## 依赖与协作

以下组合由你按任务选择，不会自动安装其他插件。

| 任务 | 插件 | 能力依据 | 使用条件或缺少时的处理 |
|---|---|---|---|
| 验证传感器数据解析 | 本插件可独立使用 | [embedded-unit-test-generator](skills/embedded-unit-test-generator/SKILL.md) | 生成用例可离线进行。执行用例需要工程的测试框架，实测需要板卡；产测桌面程序另需 Python 和 PySide6。 |
| 复现构建或采集运行日志 | [THEM Delivery](https://github.com/shuai-yemao/them-delivery#readme)（可选） | [build-preflight](https://github.com/shuai-yemao/them-delivery/blob/main/skills/build-preflight/SKILL.md) | 提供已有构建命令和日志，未运行项保留待测 |
| 登记变更和测试证据 | [THEM Project Management](https://github.com/shuai-yemao/them-project-management#readme)（可选） | [embedded-change-report](https://github.com/shuai-yemao/them-project-management/blob/main/skills/embedded-change-report/SKILL.md) | 导出测试结果后手工交接项目负责人 |

## 更新与常见问题

**如何更新？** 在「插件 → 市场」找到 THEM Verification，点击「升级」，新建会话核对版本和技能。

**为何仍看到旧版？** 先核对市场是否固定在 develop，再检查是否选中了旧插件。参考[安装排障](docs/troubleshooting.md)。

THEM 是 **TNSH's Embedded** 的缩写。THEM Verification 为嵌入式软件项目提供单元测试、静态分析、缺陷排查、内存分析和验证流程 Skills。

此仓库由 MCU Workbench 的 `them-verification` 插件拆分而来，现有六个入口的变化见迁移表。Skills、最小契约 helper、Skill map、测试和校验工具都随本仓库独立维护。

## Cursor 本地插件

```sh
git clone https://github.com/shuai-yemao/them-verification.git ~/.cursor/plugins/local/them-verification
```

更新时在本地仓库执行 `git pull`，然后在 Cursor 执行 **Developer: Reload Window**。Cursor manifest 按宿主协议使用小写 kebab-case ID；THEM Verification 品牌名显示在 README 与市场描述中。

## 本地开发与验证

需要 Node.js 18 或更高版本：

```sh
npm ci
npm test
npm run validate
npm run validate:manifests
npm run validate:links
npm run pilot
```

如需把 Skills 复制到工程的 `skills/` 目录，必须显式传入该工程的绝对路径：

```sh
npm run sync:skills -- --project-root /absolute/path/to/firmware-project
```

同步器不推断全局工程路径；它只写入显式工程中的 Skill 目录，并通过本插件 marker 检查已有内容是否仍由本插件管理。

## 已实现功能

- `embedded-unit-test-generator`：C/C++ 模块和嵌入式逻辑单元测试生成。
- `static-analysis`：Cppcheck、clang-tidy 等静态分析工作流。
- `embedded-bug-hunter`：嵌入式代码缺陷与风险审查。
- `memory-analysis`：Map/ELF 内存占用分析。
- `embedded-production-test-tool`：生成产线测试桌面工具的 PySide6 项目脚手架。
- `embedded-test-documentation`：编写系统、集成和产品验收层级的测试计划与测试报告；单元测试仍由 `embedded-unit-test-generator` 负责。
- Codex 与 Cursor 单插件 manifests、本地 Skill map、manifest/link validators、测试和 pilot 报告生成。

## 更新记录

### 1.0.0 — 2026-12-02

- 从冻结源提交 `98cbc31ce23fafe41393599cd817d0e37d325d19` 保留插件历史并建立独立 GitHub 仓库。
- 随仓携带五个 Skills、本地契约 helper、Skill map、Jest 测试和校验工具；验证器不再依赖根仓库 catalog。
- 将 pilot 行为测试迁入本仓；Skill 投影命令要求显式目标工程路径。
- 增加 Codex/Cursor 单插件注册、MIT 许可证及干净克隆验证入口。

## 许可证

本仓库采用 [MIT License](LICENSE)。

## 常用命令

Cursor 命令 /use-verify-embedded-bug-hunter, /use-verify-embedded-unit-test-generator, /use-verify-static-analysis

Codex 可直接调用 $embedded-bug-hunter, $embedded-unit-test-generator, $static-analysis

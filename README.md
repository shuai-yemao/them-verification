# THEM Verification

THEM 是 **TNSH's Embedded** 的缩写。THEM Verification 为嵌入式软件项目提供单元测试、静态分析、缺陷排查、内存分析和验证流程 Skills。

此仓库由 MCU Workbench 的 `them-verification` 插件拆分而来，保留原 plugin ID 和六个 Skill ID。Skills、最小契约 helper、Skill map、测试和校验工具都随本仓库独立维护。

## 安装与更新

### Codex

```sh
codex plugin marketplace add shuai-yemao/them-verification
codex plugin add them-verification@them-verification
```

Codex source 只注册本插件。可使用 `codex plugin marketplace upgrade them-verification` 刷新 GitHub 来源，再通过 Codex 插件管理更新。

### Cursor 本地插件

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

- `tools-verification`：工程级主机测试、构建、内存与目标验证编排。
- `tools-quality`：代码质量、格式、注释和审查门禁。
- `embedded-unit-test-generator`：C/C++ 模块和嵌入式逻辑单元测试生成。
- `static-analysis`：Cppcheck、clang-tidy 等静态分析工作流。
- `embedded-bug-hunter`：嵌入式代码缺陷与风险审查。
- `memory-analysis`：Map/ELF 内存占用分析。
- `embedded-production-test-tool`：生成产线测试桌面工具的 PySide6 项目脚手架。
- Codex 与 Cursor 单插件 manifests、本地 Skill map、manifest/link validators、测试和 pilot 报告生成。

## 更新记录

### 1.0.0 — 2026-12-02

- 从冻结源提交 `98cbc31ce23fafe41393599cd817d0e37d325d19` 保留插件历史并建立独立 GitHub 仓库。
- 随仓携带七个 Skills、本地契约 helper、Skill map、Jest 测试和校验工具；验证器不再依赖根仓库 catalog。
- 将 pilot 行为测试迁入本仓；Skill 投影命令要求显式目标工程路径。
- 增加 Codex/Cursor 单插件注册、MIT 许可证及干净克隆验证入口。

## 许可证

本仓库采用 [MIT License](LICENSE)。

## Core Skill commands

Cursor: /use-verify-embedded-bug-hunter, /use-verify-embedded-unit-test-generator, /use-verify-static-analysis, /use-verify-tools-quality, /use-verify-tools-verification

Codex: invoke $embedded-bug-hunter, $embedded-unit-test-generator, $static-analysis, $tools-quality, $tools-verification

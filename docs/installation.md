# 安装 THEM Verification

1. 用 `codex --version` 确认 CLI 可用。用 `codex plugin marketplace list` 核对已有来源。同名市场已存在时先看[迁移说明](migration.md)。
2. 在终端添加 Git 市场。默认分支和正式来源都是 main。

```sh
codex plugin marketplace add shuai-yemao/them-verification --ref main
```

3. 在 Codex 插件目录搜索 THEM Verification，确认开发者 TNSH、插件 ID `them-verification` 和 [main 清单](https://github.com/shuai-yemao/them-verification/blob/main/.codex-plugin/plugin.json) 的版本，选择安装。
4. 新建会话，打开[示例](getting-started.md)。应能选择 `embedded-unit-test-generator`。选择插件后发送示例，检查输入和输出是否对应。

## 更新

进入插件管理的「市场」页，在 THEM Verification 所在行点击「升级」。回到已安装插件，核对版本、中文简介与 6 个注册入口。新会话仍为旧版时按[排障步骤](troubleshooting.md)检查。

生成用例可离线进行。执行用例需要工程的测试框架，实测需要板卡；产测桌面程序另需 Python 和 PySide6。

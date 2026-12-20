# THEM Verification 迁移与回退

历史基线 [3568adb](https://github.com/shuai-yemao/them-verification/tree/3568adb) 为 `mcu-workbench-verification@them-verification`，正式身份为 `them-verification@them-verification`。原有 6 个入口，现有 6 个。下表给出每个旧入口的去向，拆分后的推荐起点只覆盖相应任务。

1. 记录来源 URL、分支、安装版本、启用状态和自定义改动。保留可恢复的旧版本副本或提交。已使用正式来源可直接升级。
2. 同名市场若固定在 develop，先在独立环境验证 main。保留开发来源的用户可跳过切换。若客户端拒绝同名来源，先备份并确认其他插件不依赖它，再手动移除旧注册，按安装页重新添加。
3. 核对新会话的版本、图标和下表中的常用技能。避免新旧身份同时响应，失败时停用新来源、恢复已保存的旧提交与启用状态。不要删除项目文件。

| 旧 ID | 迁移方式 | 当前入口 |
|---|---|---|
| `embedded-bug-hunter` | 本插件保留 | `embedded-bug-hunter` |
| `embedded-unit-test-generator` | 本插件保留 | `embedded-unit-test-generator` |
| `memory-analysis` | 本插件保留 | `memory-analysis` |
| `static-analysis` | 本插件保留 | `static-analysis` |
| `tools-quality` | 按任务选择新入口 | `static-analysis` |
| `tools-verification` | 按任务选择新入口 | `embedded-test-documentation` |

新增入口和分工见[完整清单](skills.md)。

旧质量检查已拆分。静态告警用 static-analysis，编码规范可交给 THEM Project Management，测试记录用 embedded-test-documentation。

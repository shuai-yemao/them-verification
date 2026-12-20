# THEM Verification 排障

| 现象 | 先看什么 | 如何处理 |
|---|---|---|
| 目录里找不到 | 在已安装列表还是浏览目录 | 添加市场后在浏览目录搜 THEM Verification，核对 `them-verification` |
| 只有卸载按钮 | 当前页是否为插件详情 | 从市场管理页选择该市场的升级按钮 |
| 版本未变 | `codex plugin list --marketplace them-verification --json` | 比较 installed 版本和 [Release](https://github.com/shuai-yemao/them-verification/releases)，核对 main，再开新会话 |
| 名称冲突 | `them-verification` 的仓库 URL 和分支 | 按[迁移表](migration.md)核对，不清空全局缓存 |
| 看不到预览 | 客户端是否展示截图字段 | 查看 [README 功能示意](../README.md)，记录版本和页面位置 |
| 示例缺少依据 | 函数声明、输入格式、错误码定义及已有测试日志 | 抽查一个边界长度和一个错误码，确认期望值来自接口契约，并核对是否有实际执行日志。 |

仍无法定位时，记录客户端版本、市场来源、插件版本、脱敏后的错误及复现步骤。终端刷新成功不能证明界面升级已生效。

# 维护 THEM Verification

正式用户使用 main，开发工作在 develop。需要 Node.js 24、npm 和 Git。在独立克隆的仓库根目录执行以下检查。

```sh
npm ci --ignore-scripts
npm test
npm run validate
npm run validate:manifests
npm run validate:links
```

## 改动核对

- 保持市场和插件的 `them-verification` 身份、skills 目录与安装策略一致。增加技能时同步 skill-map.json、中文展示信息及[技能表](skills.md)。
- [展示测试](../tests/codex-product.test.js)覆盖资源路径、PNG、提示词、清单和文档。预览展示的是操作示例，桌面渲染需单独验证。
- 在隔离环境安装候选，核对名称、图标、开发者、三个提示词、版本与 6 个入口。尝试第一个示例。抽查一个边界长度和一个错误码，确认期望值来自接口契约，并核对是否有实际执行日志。
- 更新时保留旧版证据，使用市场升级后在新会话核对新增内容，记录客户端版本。不要以重装替代升级验证。

[自动发布、权限及故障恢复](release.md) · [更新记录](../CHANGELOG.md)

# THEM Verification 发布操作指南

日常维护从 [Actions](https://github.com/shuai-yemao/them-verification/actions) 开始。先看左栏是否有 **Release Plugin**。仅在本地开发或仅推送到 develop 时，默认分支还没有新工作流，页面不会提供手动运行入口。首次上线见文末。

## 第一次练习：只模拟

1. 确认 develop 比上次正式版有新提交。打开 **Actions → Release Plugin → Run workflow**。
2. 在 **Use workflow from** 选 **main**，不要选 develop。这里选择的是执行哪份流程。候选内容来自 develop。
3. 选择 `operation=prepare`、`bump=patch`。可将 develop 上完整的 40 位提交 SHA 填入 `source_sha`，留空用当前 develop。保持 **dry_run 勾选**。
4. 点击 **Run workflow**，进入本次运行。展开 **preview**。查看任务摘要中的原版本、新版本、main 与 develop 提交、候选树、变更日志、文件清单。
5. 检查 **Validate exported candidate** 是否成功。候选版本已经写入 Runner 上的临时副本，CI 对它运行全部测试。candidate 和 publish 应跳过。仓库不增加分支、PR、Tag 或 Release。

例如 2.1.6 的 Patch、Minor、Major 依次得到 2.1.7、2.2.0、3.0.0。模拟失败也不会发布。无新提交时，工作流会拒绝空版本。

## 从模拟到正式发布

先完成下方权限准备。记录模拟通过的 **source SHA**。重新选 prepare，填相同 SHA，选择相同 bump。**取消 dry_run 即授权建立候选 PR，合并后会正式发布。** 首次不要开启自动合并。

| 看到的位置 | 要确认的事 |
|---|---|
| preview | 对比两次的来源、文件和版本。跨 UTC 日期运行会改变日志日期与树，请重新核对 |
| candidate | 检查生成的 `codex/release/manual/运行编号` 分支和 PR 链接 |
| Pull requests | 目标必须是 main。若出现 Approve workflows，先审阅差异再允许运行。等 validate 通过、必要审核完成后，使用 **Create a merge commit**，不可 squash 或 rebase |
| Actions → CI | 找到 main 的 push 运行，确认 SHA 是刚合并的提交。此时市场已经可见 |
| Actions → Release Plugin | 找到由上述 CI 完成触发的下一次运行，查看 publish。它核对 PR、生成记录、候选树、版本和检查结果，再创建标签和 Release |
| Releases 与 Codex | 检查 Tag 与 main 指向同一提交。干净环境按 README 安装；已有用户在「插件 → 市场」升级。核对版本和新会话 Skill 内容 |

普通 push 不会直接发布。每次 CI 完成都可能出现一条 Release Plugin 运行记录，不匹配的任务会显示 skipped。CI 与发布分开运行，可分别看日志。

## 模式与权限

在仓库 **Settings → Secrets and variables → Actions → Variables** 管理模式。变量不应包含密码。

| 变量 | 默认 | 作用 |
|---|---|---|
| RELEASE_MODE | 未设置即 manual | 用户明确结束学习后才设为 `auto`。develop 的 push CI 通过后准备候选 PR，合并 main 并通过 CI 后发布。仍可手动操作 |
| RELEASE_AUTO_MERGE | 未设置即关闭 | 仅当此值为 enabled 且 RELEASE_MODE 为 auto 时，自动候选才会申请合并。手动发起的 PR 保留人工审核。 |

**需要人在网页完成的设置**

1. **Settings → Branches / Rules → Rulesets**：保护 main，要求通过 PR 合并、必需检查 `validate`、合并前与目标分支保持最新，禁止强推。允许 merge commit，避免线性历史或压缩合并。保护 develop 和工作流文件的写权限，仅信任维护者。保护 `v*` 标签免于覆盖或删除，同时允许发布任务新建标签。
2. **Settings → Actions → General**：允许所用的官方 Actions。保持默认令牌只读，各任务单独请求权限。若使用内置 GITHUB_TOKEN 创建 PR，需允许 GitHub Actions 创建 PR。此权限选项还涉及审核能力，请按组织策略决定，流程不会给自己审批。分支保护或策略不满足时停止，禁止临时绕过。
3. 自动合并只使用内置临时令牌。merge.yml 核对候选来源，匹配同仓机器人 PR 的确切提交和只读 CI，必要时请求运行该检查，通过后按精确 SHA 请求受保护合并并再次调度 main CI。权限不足或检查失败时保留 PR。
4. GitHub 为避免循环，内置令牌发起的事件不一定再次触发 CI。手动模式下由维护者批准运行并合并。自动模式只请求启动经过来源核验的机器人 PR 检查，不批准代码审查。参考 [GitHub 触发规则](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)。

自动定版根据上次正式 main 至候选之间的非合并提交计算。含 `!` 或 `BREAKING CHANGE:` 优先 Major，其次 `feat:` 为 Minor，其他规范提交（含纯文档）为 Patch。无法分类则停止，改用手动选择。一次只处理一个候选，期间新提交保留到下一轮。发布完成后通过常规 PR 将 main 合回 develop，避免版本、README 和更新日志冲突。

## 失败怎么处理

先打开失败的 Job，展开第一条红色 Step。保留分支、SHA、运行链接与首条错误，分享前遮蔽敏感信息。

| 问题 | 处理 |
|---|---|
| main 已移动、候选冲突或另有发布 PR | 先处理旧 PR。同步分支后再模拟。不要强推候选 |
| CI 失败 | 修复 develop 的失败项后重新准备。临时网络问题可用 Re-run failed jobs |
| 权限不足或审核等待 | 查看 Settings 和 PR 提示，完成所需人工操作。没有成功的候选运行不要合并 |
| main 已合并，标签或 Release 缺失 | 先使该 SHA 的 main CI 通过，再在 main 选 `recover`，填完整合并 SHA，勾选 dry_run 核对；确认后取消勾选重跑。不要用 prepare 再升版本 |
| Tag 已指向别的提交 | 立即停止，查明冲突。禁止覆盖或删除历史标签 |
| 内容有误 | 关闭自动开关并暂停待合并 PR。已合并内容对用户可见，使用修复提交和更高版本恢复。关闭开关不会撤销已经运行的任务 |

恢复仅处理当前 main。相同版本、相同提交可补齐缺失步骤，登记完成后重复操作不再创建版本。若已有草稿或预发布，需要人工核对。停止自动发布时设回 manual、关闭自动合并并检查尚未合并的候选；已由人工发起的正式 PR 合并仍会发布。

## 首次上线（仅维护者）

当 main 还没有 release.yml 时，先在隔离仓演练。核对 main 是上个正式 Tag 对应的提交，develop 已包含 B3，工作区干净。使用 Git 2.38+ 和 Node.js 24。以下命令仅生成本地候选提交对象，不改变分支或推送：

```powershell
node scripts/release.js bootstrap <main完整SHA> <develop完整SHA> minor
```

核对返回的 candidate、tree、版本和差异。经发布授权后，用该候选提交创建 `codex/release/bootstrap/0` 分支和指向 main 的 PR，按前述检查合并。首次部署的 publish 仅提示，不自动登记。由维护者通过 recover 先模拟再正式补登。main 已有工作流后这个入口会拒绝再次引导。

配置入口：[CI](../.github/workflows/ci.yml) · [Release Plugin](../.github/workflows/release.yml) · [版本计算](../scripts/release-plan.js) · [发布校验](../scripts/release.js)。

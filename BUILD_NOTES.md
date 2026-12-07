# 构建与验收记录

## 第二轮 · 开源准备

- 增加中文 Issue、PR 模板与社区行为准则，以及 `changji.yaml` 的 VS Code 高亮骨架。扩展清单、语言配置与本机 VS Code 自带的 YAML 语法范围已核对。
- 将完整的《夜班便利店》示例放到 `examples/night-shift/`，并用测试核对初始化模板与示例内容。补充《从零写一集》教程。
- 新增第九条规则 `location.missing`，涵盖连续场次内前后漏填地点的正反例。`changji doctor` 使用同一套项目读取和配置校验逻辑，并从 CLI 包的 `engines.node` 获取最低支持版本。
- `changji export --shot-list` 可按全项目或指定剧集附加一份分镜 CSV。测试覆盖文字转义、分集范围和可能被识别为公式的内容。

在 Windows、Node.js 24.19.0 和 pnpm 12.18.0 上依次通过 `pnpm install`、`pnpm build`、`pnpm test`、`pnpm typecheck`、`pnpm lint`。43 项测试全部通过。`pnpm install --frozen-lockfile --offline` 也通过。

直接在 `examples/night-shift/` 验收。`check` 返回 1，报告预期的 1 个错误和 1 个警告。`export --platform all --shot-list` 生成四份 Markdown 提示词和一份 `shots.csv`。`stats` 报告 2 集、8 个镜头、44 秒。`doctor` 通过 Node.js 版本和项目结构检查。用 `git check-ignore` 验证提示词、日志、依赖、构建、覆盖率和导出目录均被忽略。

以下记录为第一轮实现与验证结果。

## 实现

- 五个 TypeScript workspace 包分别提供类型、解析和校验、内置规则、提示词导出、中文 CLI。
- 支持 `init`、`check`、`export`、`status`、`characters`、`episodes`、`stats`、`rules` 和 README 中的别名。全部命令可离线运行。
- 八条规则均可在 `changji.yaml` 开关和调整级别，每条诊断都有编号、位置、严重级别与中文修复建议。
- 四个平台各有独立提示词模板。角色固定外观取自 `appearanceLock`，可导出 Markdown 或 JSON。
- 初始化模板包含空项目和《夜班便利店》示例。示例有两集、三位角色、八个镜头，成片合计 44 秒。
- 仓库包含 pnpm 锁文件、MIT 许可、Windows/Linux CI、规则手册和贡献指南。

## 本机验证

使用 Windows、Node.js 24.19.0 和 pnpm 12.18.0 完成以下验证。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm typecheck
pnpm lint
pnpm --filter @changji/cli exec changji --help
```

37 项测试全部通过，覆盖 YAML/Markdown 解析、模型诊断、八条规则的通过和触发 fixture、四平台提示词及中文 CLI。另在临时初始化的项目中执行过 `check`、`export`、`stats`、`characters`。发布 tarball 使用 npm 和 pnpm 离线安装到隔离目录。npm 安装后的命令可初始化空项目并通过检查，pnpm 安装后的命令可显示版本。也验证了 npm 全局链接的命令入口。

示例中的预期诊断是 `character.appearance_drift`（第 1 集镜头 `s03` 的发型，错误）和 `glossary.term_inconsistency`（第 2 集剧本第 5 行的“热柜”，警告）。首次运行 `check` 退出码为 1。按 README 修复两处后，`check --strict` 退出码为 0。四个平台的 Markdown 包均成功导出。

第一轮将仓库初始化为 `main`。通过 `git check-ignore` 核对了依赖、构建文件、覆盖率、缓存、提示词、日志及 `exports/` 的忽略规则。

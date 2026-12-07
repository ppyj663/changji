# 贡献指南

欢迎改进项目格式、规则、提示词模板和中文文档。报告问题时，说明 Node.js 与 pnpm 版本、运行的命令、预期和实际输出，并提供一份可以在本地重现的最小项目。可以从 `changji init --empty` 开始。

## 本地开发

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm typecheck
pnpm lint
```

源码使用 TypeScript 严格模式，测试使用 Node.js 自带的测试运行器。规则修改请增加能触发诊断和正常通过的 fixture。新增规则时，同步维护规则元数据、配置示例和[规则手册](docs/rules.md)。

修改 CLI 时，请检查根帮助和子命令帮助、退出码以及 Windows 路径。写入功能应覆盖现有 YAML 注释、独立镜头文件和重复操作。修改导出器时，请验证角色外观锁来自角色卡，同样输入的输出内容一致。修改 `night-shift` 或 `orbital-repair` 时，维护 `packages/cli/templates/` 和 `examples/` 中的对应目录。模板的 `gitignore` 对应示例中的 `.gitignore`，示例专用 README 留在 `examples/`。

改动扩展后，可按[扩展说明](extensions/vscode/README.md)生成 VSIX，并用示例项目检查“问题”面板的诊断和保存刷新。

提交 PR 时请说明用户可见的变化、验证方式和涉及的格式兼容性。提交代码或 fixture 前，请移除私人剧本、生成的提示词和运行日志。贡献按本仓库 MIT 许可发布。

参与项目讨论时请遵守[社区行为准则](CODE_OF_CONDUCT.md)。

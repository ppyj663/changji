# 架构

场记使用 pnpm workspaces 和 TypeScript project references。包之间通过公开入口导入，CLI 可打包为单文件程序并随附模板。

| 工作区包 | 职责 |
| --- | --- |
| `@changji/types` | 项目和镜头数据结构、诊断契约、平台标识。 |
| `@changji/core` | 读取和校验项目、运行注册规则、解析剧本、从创意编排短剧项目。 |
| `@changji/rules` | 提供 16 条规则以及默认级别、描述和修复建议。 |
| `@changji/exporters` | 生成五平台逐镜头提示词、分镜 CSV 和角色锁定卡。 |
| `@changji/cli` | Commander 命令、中文输出、脚手架、项目文件写入、安全修复和本地导出。 |

读取阶段校验类型、唯一性和目录布局。YAML 通过抽象语法树定位错误，Markdown 记录正文起始行。规则阶段使用已解析的只读视图和诊断回调，规则表现由核心引擎应用配置。镜头顺序来自清单或文件名，剧集按 `number` 排序。相同输入生成稳定的诊断顺序和导出内容。

写入命令通过项目内的短期锁协调 CLI 进程。创建资料卡时以独占方式发布文件，更新镜头清单时编辑 YAML 文档节点并替换旧文件。`fix` 从模型和词表计算候选改动，确认后逐文件应用。VS Code 扩展启动已打包的 CLI，消费相同的 JSON 诊断。

`watch` 和 `check` 共用检查入口。监视命令对项目源文件定期比对路径和文件元数据，变化时重新读取项目。`report` 从同一项目模型和规则引擎生成 Markdown，诊断统计与 `check` 同源。

`core/draft` 从创意中提取人物、地点和冲突线索，选取故事结构，用创意哈希选择剧名和角色名。主线节点在不同集数中保留，独立支线按集数加入。分集剧本与 YAML 共享分镜数据，本集实体清单从镜头引用导出。`draft` 和 `import` 共用目录交付和备份逻辑，`draft` 会先加载和检查暂存目录，通过后才替换目标。

## 扩展规则

规则从 `@changji/types` 的 `Rule` 接口获取契约。每条规则有唯一 `code`、`description`、`severity`、`suggestion` 和 `check` 方法。 `check` 通过 `report(source, message)` 返回结果，级别由核心应用；可用 `fieldSource(record, 'field')` 定位对象字段。

程序调用者可将自定义规则连同 `builtinRules` 传给 `checkProject(project, [...builtinRules, customRule])`。内置 CLI 的规则由 `packages/rules/src/index.ts` 注册。

## 构建和测试

`tsc -b` 按依赖编译工作区。 `pnpm build` 再用 Rollup 将 CLI、解析器和命令行依赖打包到 `packages/cli/dist/index.js`。这个文件和模板即可用于 CLI 发布包。 `pnpm typecheck` 使用相同的 TypeScript 项目引用做增量检查。

根目录的 `tests/` 包含模型验证、规则正反例、平台导出、项目写入和扩展的诊断回归测试。GitHub Actions 在 Windows 和 Linux 上运行构建、类型检查、Lint 和测试。

# 场记 / changji

场记是面向长篇文字、剧本和短剧设定的本地 CLI。一个文件夹就是一个项目。用 Markdown 写正文，用 YAML 维护角色、术语、道具和分镜，文件可以直接用 Git 查看差异和回溯。

当角色跨集换了写法，或者钥匙在相邻镜头凭空出现时，场记给出具体位置和中文修复建议。写完分镜后，可以把固定角色外观连同镜头动作导出给四个平台。初始化、检查、统计、导出均在本机运行。

## 安装

需要 Node.js 22.13 或更新版本，以及 pnpm。仓库锁定 pnpm 12.18.0。请在仓库根目录安装依赖并构建。

```sh
pnpm install
pnpm build
pnpm --filter @changji/cli exec changji --help
```

也可直接执行 `node packages/cli/dist/index.js --help`。安装依赖后，CLI 和提示词模板均可离线使用。

把已构建的包链接到 npm 的全局 bin 目录后，就能在任意目录调用 `changji`。

```sh
cd packages/cli
npm link --omit=dev --ignore-scripts
changji --help
```

支持 `pnpm link --global` 的 pnpm 版本也可在 `packages/cli` 中调用该命令。使用本仓库锁定的 pnpm 12 时，可在仓库根目录打包，再全局安装 tarball。

```sh
pnpm --filter @changji/cli pack --pack-destination ./dist
pnpm add --global ./dist/changji-cli-0.1.0.tgz
```

全局命令需要 npm 或 pnpm 的全局 bin 目录在 `PATH` 中。源码目录内调用不需要全局安装。

## 快速开始

以下命令假定已完成全局链接。未全局链接时，把 `changji` 换成 `node packages/cli/dist/index.js`，并在仓库根目录运行。

```sh
changji init ./my-show
changji check ./my-show
changji characters ./my-show
changji stats ./my-show
changji export ./my-show --platform all
```

默认示例是两集雨夜短剧《夜班便利店》，有 3 位角色、8 个镜头和 44 秒成片时长。首次检查会发现 **1 个错误和 1 个警告**。可以直接阅读仓库中的剧本、角色卡和两种分镜文件。[查看示例项目](examples/night-shift/)

根据诊断修复这两处练习问题。

1. 把 `episodes/ep01/shots.yaml` 中 `s03` 的林乔发型由“齐肩卷发”改为“齐耳黑色直发”。
2. 把 `episodes/ep02/script.md` 中的“热柜”改为“热饮柜”。

修完可运行 `changji check ./my-show --strict`。自己的项目可以从 `changji init ./my-show --empty` 开始。[从零写一集](docs/first-episode.md)

## 命令

| 命令 | 别名 | 用途 |
| --- | --- | --- |
| `init [path]` | | 建立项目，可用 `--empty` 生成空骨架。 |
| `check [path]` | `validate` | 检查格式和连戏。支持 `--strict` 和 `--format json`。 |
| `doctor [path]` | | 检查 Node.js 版本、项目布局和文件格式。 |
| `export [path]` | `prompt` | 导出提示词。支持 `--platform`、`--episode`、`--out`、`--format`、`--shot-list`。 |
| `status [path]` | `overview` | 查看项目、资料卡、分镜数量和检查概况。 |
| `characters [path]` | `cast` | 列出角色 id、姓名和别名。 |
| `episodes [path]` | `list` | 按集数列出剧集及镜头数。 |
| `stats [path]` | | 统计分集及全项目的镜头数量和时长。 |
| `rules [path]` | | 显示规则、默认级别和生效开关。 |

`init` 默认以当前目录为目标，允许目录里已有 `.git`。其他命令省略路径时从当前目录向上查找 `changji.yaml`。运行 `changji <命令> --help` 查看简体中文帮助。

`check` 退出码为 `0` 时检查通过，`1` 表示有错误或在 `--strict` 模式下有警告，`2` 表示命令用法或操作失败。JSON 诊断包含 `diagnostics` 和 `summary`，适合 CI。

`doctor` 退出码为 `0` 时环境和结构检查通过，`1` 表示 Node.js 版本或项目文件存在问题，`2` 表示命令用法或操作失败。可接着用 `check` 检查引用和连戏。

## 项目目录

```text
my-show/
  changji.yaml
  bible/
    synopsis.md
    world.md
    style.md
  characters/
    lin-qiao.yaml
    chen-mo.md
  locations/
    counter.yaml
  props/
    brass-key.yaml
  glossary/
    terms.yaml
  episodes/
    ep01/
      episode.yaml
      script.md
      shots.yaml
    ep02/
      episode.yaml
      script.md
      shots/
        01.yaml
  exports/
```

资料卡支持 YAML 和带 YAML 前置元数据的 Markdown。镜头按清单顺序或文件名顺序读取，命名如 `01.yaml`、`02.yaml`。完整字段见[项目格式](docs/project-format.md)。

VS Code 扩展骨架为 `changji.yaml` 提供场记语言标识和 YAML 高亮。[扩展说明](extensions/vscode/)

## 检查规则

| 规则 | 默认级别 | 检查内容 |
| --- | --- | --- |
| `character.appearance_drift` | `error` | 固定外观属性在角色卡或镜头之间冲突。 |
| `character.name_inconsistency` | `warn` | 人名与别名的登记或标注不一致。 |
| `timeline.conflict` | `error` | 剧集、镜头时间范围倒序、重叠或越界。 |
| `prop.appear_disappear` | `warn` | 同场次道具突然出现、消失或进出记录不符。 |
| `glossary.term_inconsistency` | `warn` | 剧本、设定和镜头文案使用了要求替换的写法。 |
| `shot.duration_anomaly` | `warn` | 单镜头或剧集总时长偏离预期。 |
| `episode.missing_refs` | `error` | 引用缺失资料卡或遗漏本集清单登记。 |
| `continuity.clothing` | `warn` | 同场次的服装、妆容无缘由变化。 |
| `location.missing` | `warn` | 已标注地点的连续场次中，有镜头遗漏 `location`。 |

编辑 `changji.yaml` 中的 `rules` 可单独关闭规则或调整为 `error`、`warn`、`info`。外观、时间线和道具检查使用镜头卡中的结构化字段，术语检查也扫描 Markdown 正文。每条规则的判定与修复示例见[规则手册](docs/rules.md)。

## 提示词导出

```sh
changji prompt ./my-show --platform kling,doubao --episode ep02 --format json --out review --shot-list
```

默认按 `changji.yaml` 的平台列表导出 Markdown，写到项目下的 `exports/`。可选 `jimeng`（即梦）、`kling`（可灵）、`xiaoyunque`（小云雀）、`doubao`（豆包），或使用 `all`。每个平台生成一个包，包内按集和镜头排列。复制单条提示词到对应平台即可。角色的固定外观来自 `appearanceLock`，可复用于每支提示词。文件命名、JSON 结构和覆盖行为见[导出格式](docs/exports.md)。

加上 `--shot-list` 会在同一输出目录额外生成一份分镜 CSV，便于用电子表格查看镜头、时长、地点、角色和对白。

## 开发

```sh
pnpm build
pnpm test
pnpm typecheck
pnpm lint
```

[架构](docs/architecture.md) · [贡献指南](CONTRIBUTING.md) · [社区行为准则](CODE_OF_CONDUCT.md) · [更新日志](CHANGELOG.md) · [MIT 许可](LICENSE)

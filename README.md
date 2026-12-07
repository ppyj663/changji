# 场记 / changji 0.2.0

场记是面向长篇文字、剧本和短剧的离线 CLI。用 Markdown 写剧本，用 YAML 管理资料卡和镜头，再用 14 条规则检查外观、对白、时间线、地点、道具和剪辑接续。检查结果带文件位置和中文建议，可在终端、CI 和 VS Code 的“问题”面板查看。

## 安装

需要 Node.js 22.13 或更新版本。源码工作区使用 pnpm 12.18.0。

```sh
pnpm install --frozen-lockfile
pnpm build
node packages/cli/bin/changji.js --help
```

从源码构建的 CLI 可直接用 `node packages/cli/bin/changji.js` 运行。以下示例使用 `changji` 命令，若希望在任意目录调用，可在仓库根目录打包后安装。

```sh
pnpm --filter @changji/cli pack --pack-destination ./dist
npm install --global ./dist/changji-cli-0.2.0.tgz
changji --version
```

## 从示例开始

```sh
changji init ./my-show --template night-shift
changji check ./my-show --format json
changji fix ./my-show --dry-run
changji fix ./my-show --yes
changji check ./my-show --strict
changji export ./my-show --platform all --shot-list --characters-lock
```

| 模板 | 内容 | 首次检查 |
| --- | --- | --- |
| `night-shift`（默认） | 《夜班便利店》，雨夜里的一张旧小票。2 集、8 个镜头、44 秒。 | 1 个外观错误和 1 个词表警告，均可用 `fix` 修复。 |
| `orbital-repair` | 《轨道维修工》，即将退役的空间站收到失联拖船的识别信号。2 集、8 个镜头、45 秒。 | 2 个警告，分别是词表变体和镜头对白的说话人错字。 |
| `empty` | 空项目骨架，可用 `--empty` 快捷创建。 | 等待填写剧本和资料卡。 |

[夜班便利店](examples/night-shift/) · [轨道维修工](examples/orbital-repair/) · [从零写一集](docs/first-episode.md)

## 管理项目

```sh
changji init ./new-show --empty
changji add character lin --project ./new-show --name 林乔 --alias 小乔 --appearance "发型=齐耳黑色直发"
changji add episode ep01 --project ./new-show --title "最后一位顾客"
changji add shot ep01 --project ./new-show --duration 5 --framing 中景
changji show episode ep01 --project ./new-show
```

`add episode` 建立剧集资料、Markdown 剧本和镜头清单。`add shot` 与 `generate shots` 沿用本集的镜头布局，生成可直接编辑的卡片。填写地点卡并更新本集引用后，运行 `check` 核对草稿。`doctor` 检查软件环境、结构、缺失的设定和空剧集。

从项目目录或其子目录调用时可省略项目路径。所有命令的参数、别名和退出码见[命令手册](docs/commands.md)。

## 项目文件

```text
my-show/
  changji.yaml
  bible/
    synopsis.md
    world.md
    style.md
  characters/
  locations/
  props/
  glossary/terms.yaml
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

资料卡支持 YAML 与带 YAML 前置元数据的 Markdown。镜头按清单顺序或文件名顺序读取，项目源文件可用 Git 查看版本差异。[项目格式](docs/project-format.md) · [检查规则](docs/rules.md) · [自动修复](docs/fix.md)

## 导出与编辑器

`export` 可为即梦、可灵、小云雀和豆包生成 Markdown 或 JSON 提示词包，同时导出分镜 CSV 和独立角色锁定卡。固定外观来自角色卡，镜头可补充服装、妆容、机位和接续说明。CLI 与扩展都在本机工作。[导出格式](docs/exports.md)

VS Code 扩展支持离线打包和从 VSIX 安装。它会高亮项目 YAML，并在打开项目或保存后刷新“问题”面板。[扩展安装与开发运行](extensions/vscode/README.md)

## 开发

```sh
pnpm build
pnpm test
pnpm typecheck
pnpm lint
```

[架构](docs/architecture.md) · [贡献指南](CONTRIBUTING.md) · [更新日志](CHANGELOG.md) · [MIT 许可](LICENSE)

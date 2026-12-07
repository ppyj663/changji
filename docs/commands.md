# 命令手册

各级命令的 `--help` 均提供简体中文说明。`changji --version` 和 `changji -V` 显示 CLI 版本。示例假定已安装 `changji`，也可在仓库根目录用 `node packages/cli/bin/changji.js` 替代。

## 路径与命令

`init` 的路径默认是当前目录，只允许空目录或已有 `.git` 的目录。其他命令从当前目录向上寻找 `changji.yaml`，也可以明确指定含有此文件的项目根目录。`add`、`show`、`generate` 的子命令使用 `--project <目录>`，其余项目命令使用位置参数 `[路径]`。

| 命令 | 别名 | 用途 |
| --- | --- | --- |
| `init [路径]` | | 初始化 `night-shift`、`orbital-repair` 或 `empty` 模板。 |
| `add character <id>` | | 创建角色 YAML 卡。 |
| `add episode <id>` | | 创建剧集资料、剧本和分镜。 |
| `add shot <episodeId>` | | 在指定剧集尾部添加一张镜头卡。 |
| `generate shots <episodeId> --count N` | | 批量追加 1 至 100 张镜头卡。 |
| `show character <id>` | | 展示别名、外观锁定、性格、关系和资料源文件。 |
| `show episode <id>` | | 展示剧集引用、故事时间轴、剧本路径和镜头明细。 |
| `characters [路径]` | `cast` | 列出角色、别名和外观锁定数。 |
| `episodes [路径]` | `list` | 按集数列出剧集、镜头数、成片时长。 |
| `status [路径]` | `overview` | 显示项目、卡片、分镜及检查概况。 |
| `stats [路径]` | | 汇总各集及全项目的分镜数和时长。 |
| `rules [路径]` | | 查看所有规则，以及项目中的生效级别和开关。 |
| `check [路径]` | `validate` | 检查数据格式、引用、连戏和术语。 |
| `doctor [路径]` | | 检查 Node.js、配置和目录结构。 |
| `fix [路径]` | | 预览或应用有限的自动修复。 |
| `export [路径]` | `prompt` | 导出提示词、分镜 CSV 和角色锁定卡。 |

## 新建与查看

```sh
changji init ./station --template orbital-repair
changji init ./draft --empty
changji add character ling --project ./draft --name 罗玲 --alias 小罗 --appearance "发型=短黑发" --appearance "标记=白色方形胸牌"
changji add episode ep01 --project ./draft --number 1 --title "第一次通话"
changji show character ling --project ./draft
changji show episode ep01 --project ./draft
changji list ./draft
```

- `init -t, --template` 选择模板，默认 `night-shift`。`--empty` 等同于 `--template empty`。
- `add character` 支持反复传入 `--alias` 与 `--appearance 属性=描述`，以及可选的 `--description`、`--personality`。提供姓名和至少一项锁定外观即可非交互运行。在终端省略必填值时会提示填写，也可用 `-i, --interactive` 显式进入交互。
- `add episode` 支持 `--number` 和 `--title`。未指定集数时使用当前最大集数加一。`--from-template empty` 建立空骨架。`--from-template night-shift` 或 `orbital-repair` 复制该示例的第一集并重写标识、集数和标题。复用示例材料时，需要在目标项目核对角色、地点、道具和故事时间线。
- `add shot` 和 `generate shots` 都支持 `--duration`、`--framing`、`--scene`、`--location`、可重复的 `--character` 以及 `--action`。默认生成 5 秒的中景，角色清单为空，动作是待填占位。场次沿用最后一镜或使用 `main`。地点优先使用同场最后一镜的地点，也可从本集唯一地点推定。
- 传入 `--location` 或 `--character` 前，先把卡片 ID 登记到 `episode.yaml` 的对应清单。旧项目使用独立镜头文件时，追加操作会继续在 `shots/` 中生成文件。

```sh
changji add shot ep01 --duration 4.5 --framing 近景 --scene opening --location studio --character ling --action "罗玲按下通话键。"
changji generate shots ep01 --count 3 --duration 5
```

## 检查、诊断和修复

```sh
changji check ./station --format json --strict
changji doctor ./station --strict
changji rules ./station
changji fix ./station --dry-run
changji fix ./station --yes
```

`check --format` 接受 `text` 和 `json`，默认 `text`。JSON 在标准输出返回 `diagnostics` 和 `summary`。每条诊断包含 `code`、`severity`、`message`、`suggestion` 与 `source`。`source.file` 是相对项目根目录的正斜杠路径，行列从 1 开始，字段里的数组索引从 0 开始。诊断按文件、行、列、错误码、字段、消息排序。`summary` 包含 `error`、`warn`、`info` 的计数。

| 退出码 | `check` | `doctor` |
| --- | --- | --- |
| `0` | 无错误。使用 `--strict` 时也须没有警告。 | Node.js 和结构检查通过。使用 `--strict` 时也须没有结构警告。 |
| `1` | 有规则或项目格式错误，或严格模式有警告。 | Node.js 版本、项目结构或规则配置有错误，或严格模式有警告。 |
| `2` | 用法错误或无法完成命令的运行错误。 | 用法错误或无法完成命令的运行错误。 |

`doctor` 处理文件可读性、YAML 格式、重复实体 ID、重复剧集集数或镜头 ID、混用镜头布局，以及三份设定缺失、没有剧集、剧本为空和剧集没有镜头。故事内容由 `check` 检查。其他命令通常以 `0` 表示完成，`1` 表示项目数据读取或验证失败，`2` 表示命令用法或操作失败。错误附中括号代码。

`fix` 默认等同于 `--dry-run`。应用预览中的改动时用 `-y, --yes`。[修复范围与示例](fix.md)

## 导出

```sh
changji export ./station -p kling,doubao -e ep02 -f json -o review --shot-list --characters-lock
```

`-p, --platform` 可用逗号分隔平台，或传 `all`。`-e, --episode` 使用剧集 ID。`-f, --format` 选择 `md` 或 `json`。`-o, --out` 使用相对项目根目录的路径或绝对路径。`--shot-list` 增加一份分镜 CSV，`--characters-lock` 增加角色锁定卡。[完整导出格式](exports.md)

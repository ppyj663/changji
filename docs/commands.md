# 命令手册

适用于场记 0.5.0。项目文件使用 `version: 1`。

## draft

```sh
changji draft ./my-show --idea "凌晨便利店里，一个客人怎么也不走"
changji draft ./rescue --idea "火星基地收到来自明天的求救信号" --episodes 12 --genre 科幻
changji draft ./my-show --idea-file ./idea.txt --title "天亮以前" --episodes 4 --force
```

从一句或一段创意在本地编排故事，写出设定、资料卡、词表、分集纪要和收尾、剧本与逐镜分镜。生成阶段无需联网或 API Key。同一创意和选项在同一版本中会产生相同内容。

| 参数 | 用途 |
| --- | --- |
| `[路径]` | 默认在当前目录下新建 `changji-draft`。也可指定新目录或空目录。 |
| `--idea <文本>` | 输入创意，与 `--idea-file` 二选一。 |
| `--idea-file <文件>` | 从 UTF-8 文件读取创意，支持多行。 |
| `--episodes <集数>` | 可选 4 至 12 集的整数，默认 8 集。短版保留主线节点。 |
| `--genre <类型>` | 从创意推断，或指定悬疑、都市、科幻、喜剧等类型，影响镜头语气和分集收尾。 |
| `--title <剧名>` | 覆盖推断的剧名。 |
| `--force` | 备份并替换带 `changji.yaml` 的已有场记项目。 |

目标不能是文件系统根目录、目录链接、当前工作目录及其祖先，也不能包含创意文件。`--force` 拒绝替换目录自身含 `.git` 的项目。备份写在目标旁的 `<目录>.backup-<后缀>/project`。生成文件先通过与 `check` 相同的结构和规则检查，出现错误时保留原目标。成功返回 `0`，校验出错返回 `1`，参数或写入错误返回 `2`。

## import

```sh
changji import <剧本文件> [目标目录]
changji import ./draft.md ./my-show --title "剧名" --dry-run
changji import ./draft.md ./my-show --force
```

从中文 Markdown、纯文本或简化 Fountain 剧本生成场记项目。默认在剧本旁创建 `<文件名>-changji`。`--dry-run` 只列出将写入的文件；`--force` 可备份并替换已有场记项目（目录自身不能含 `.git`）。

各级命令的 `--help` 均提供简体中文说明。`changji --version` 和 `changji -V` 显示 CLI 版本。示例假定已安装 `changji`，也可在仓库根目录用 `node packages/cli/bin/changji.js` 替代。

## 路径与命令

`init` 的路径默认是当前目录，只允许空目录或已有 `.git` 的目录。操作已有项目的命令从当前目录向上寻找 `changji.yaml`，也可以明确指定含有此文件的项目根目录。`add`、`show`、`generate` 的子命令使用 `--project <目录>`，其余项目命令使用位置参数 `[路径]`。

| 命令 | 别名 | 用途 |
| --- | --- | --- |
| `init [路径]` | | 初始化 `night-shift`、`orbital-repair` 或 `empty` 模板。 |
| `add character <id>` | | 创建角色 YAML 卡。 |
| `add prop <id>` | | 创建道具 YAML 卡。 |
| `add location <id>` | | 创建地点 YAML 卡。 |
| `add glossary <from> <to>` | | 向词表追加统一用词。 |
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
| `review [路径]` | | 逐条审阅诊断，可接受安全修复、跳过或忽略。 |
| `watch [路径]` | | 初次检查并在源文件变化后复查。 |
| `report [路径]` | | 生成概览、角色、分集时长和本次诊断摘要。 |
| `doctor [路径]` | | 检查 Node.js、配置和目录结构。 |
| `fix [路径]` | | 预览或应用有限的自动修复。 |
| `export [路径]` | `prompt` | 导出提示词、分镜 CSV 和角色锁定卡。 |

## 新建与查看

```sh
changji init ./station --template orbital-repair
changji init ./draft --empty
changji add character ling --project ./draft --name 罗玲 --alias 小罗 --appearance "发型=短黑发" --appearance "标记=白色方形胸牌"
changji add prop relay --project ./draft --name 继电片 --description "背面有一圈蓝色标线。"
changji add location studio --project ./draft --name 通话室
changji add glossary 继电板 继电片 --project ./draft
changji add episode ep01 --project ./draft --number 1 --title "第一次通话"
changji show character ling --project ./draft
changji show episode ep01 --project ./draft
changji list ./draft
```

- `init -t, --template` 选择 `night-shift`（默认，《夜班便利店》）、`orbital-repair`（《轨道维修工》）或 `empty`（空骨架）。`--empty` 等同于 `--template empty`。`init` 可以直接在脚本中运行。
- `add character` 支持反复传入 `--alias` 与 `--appearance 属性=描述`，以及可选的 `--description`、`--personality`。提供姓名和至少一项锁定外观即可非交互运行。在终端省略必填值时会提示填写，也可用 `-i, --interactive` 显式进入交互。
- `add prop` 和 `add location` 需要 `--name`，可选 `--description`。标识使用小写英文字母、数字、短横线或下划线，须以字母或数字开头并可用作文件名。新卡分别写入 `props/<id>.yaml` 和 `locations/<id>.yaml`。已有 ID 会返回退出码 `2`。
- `add glossary` 的第一个参数是旧写法，第二个是推荐写法。若推荐词已存在，命令将旧写法加入其 `variants`。相同映射可以安全重跑。写法冲突时请先编辑 `glossary/terms.yaml`，为每个变体保留唯一推荐词。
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
changji review ./station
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

## 逐条审阅

```sh
changji review ./examples/four-seventeen
changji review ./examples/four-seventeen --once
changji review ./examples/four-seventeen --json
```

`review` 使用与 `check` 一致的诊断顺序。交互模式显示错误码、严重级别、源位置、修复建议，以及能定位到的剧集、镜头、角色或正文。输入操作键后按回车。

| 键 | 操作 |
| --- | --- |
| `a` | 接受屏幕上显示的当前安全修复并刷新诊断。有安全修复时可用。 |
| `s` | 本轮跳过，下一次运行继续显示。 |
| `i` | 忽略当前问题，跨会话保存在 `.changji/review-state.json`。 |
| `q` 或 Ctrl+C | 退出。 |

`--once` 只显示下一条待审阅问题。`--json` 输出待审阅问题的数组，每项包含原诊断、`id`、可用的 `context` 和 `fixes` 预览。未连接交互终端时默认输出文本列表。以上三种模式都无需输入，正常获取结果时返回 `0`，项目无法加载时返回 `1`，参数或运行错误返回 `2`。

新生成、导入和初始化的项目中，`.gitignore` 包含 `.changji/`。已有项目可手动追加该规则。删除 `.changji/review-state.json` 可恢复全部已忽略的问题。忽略状态仅用于 `review`，`check` 仍报告全部诊断。修改问题对应的正文、位置或诊断内容后，更新的诊断可能重新出现。

## 监视和项目报告

```sh
changji watch ./station
changji watch ./station --once --strict
changji report ./station --out exports/review.md
```

`watch` 启动时检查一次，之后约每 300 毫秒扫描 `changji.yaml`、设定、资料卡、剧集、镜头和词表。编辑器原子保存、新建或删除文件均可触发。`exports/`、Git 数据和临时写入目录无需复查。持续监视会在文件格式出错后继续等待下次保存。

`watch --once` 与 `check` 的文本输出和退出码一致。持续监视收到 Ctrl+C 或 `SIGTERM` 时使用最后一次检查的退出码。`0` 表示检查通过，`1` 表示有错误或 `--strict` 模式下有警告，`2` 表示用法或运行错误。

`report` 默认把 Markdown 写到标准输出。`--out` 接受相对项目根目录或绝对文件路径，自动创建父目录，并更新同名报告。诊断来自本次读取的项目，报告按错误、警告、提示列出前 10 条并给出总数。报告生成成功返回 `0`，包括有规则诊断的项目。项目无法读取或格式错误返回 `1`，文件写入失败返回 `2`。

## 导出

```sh
changji export ./station -p jimeng,kling,generic -e ep02 --shot-list
```

`-p, --platform` 可用逗号分隔平台，或传 `all`。`-e, --episode` 使用剧集 ID。`-f, --format` 选择 `md` 或 `json`。`-o, --out` 接受相对项目根目录或绝对路径。`--shot-list` 增加分镜 CSV。Markdown 默认附带角色一致性卡，可用 `--no-characters-lock` 省略。显式加 `--characters-lock` 可在 JSON 导出中附带卡片，或在无镜头的项目中生成卡片。[完整导出格式](exports.md)

# 提示词导出

```sh
changji export ./my-show -p jimeng,kling,generic -e ep01 --shot-list
changji export ./my-show --platform all
changji prompt ./my-show -p kling,doubao -e ep02 -f json -o review --shot-list --characters-lock
```

场记 0.4.0 默认把 Markdown 写到项目内的 `exports/`。平台来自 `changji.yaml` 的 `export.platforms`，省略该配置时使用即梦、可灵和通用。相对的 `--out` 路径以项目根目录为准，也可传绝对路径。默认输出每个平台一份提示词和一份角色一致性卡。

| 平台 | 标识 | 模板侧重点 |
| --- | --- | --- |
| 即梦 | `jimeng` | 人物一致性、动作节拍、构图、视角与剪辑接点 |
| 可灵 | `kling` | 主体外观、镜头运动、摄影机位置与转场衔接 |
| 通用 | `generic` | 景别、时长、动作、连续性和视觉风格，适合按字段复制到其他工具 |
| 小云雀 | `xiaoyunque` | 剧情动作、整片风格、镜头方位与分镜接续 |
| 豆包 | `doubao` | 单镜头任务、画面要求、取景角度和前后镜头衔接 |

每条提示词使用镜头景别、时长、角色、地点、在场道具、动作和可选对白。若填写 `cameraAngle` 或 `cutReason`，模板会加入相应的机位和剪辑说明。固定外观来自角色卡，服装和妆容来自当前镜头或同一连续场次里该角色最近一次填写的值。切换场次后以新场次记录为准。全片风格来自 `bible/style.md`。

## 文件名和格式

- 导出全项目时形如 `prompts-jimeng.md`。
- 导出指定集时形如 `prompts-jimeng-ep02.json`。
- Markdown 按剧集、镜头分组。在对应平台文件内找到要制作的镜头，把代码块整段复制到提示词输入框。
- JSON 包含 `schemaVersion`。提示词包保留原有的 `version` 字段。`locationId`、`storyTime`、`cameraAngle`、`cutReason` 由镜头实际提供的值决定。

```json
{
  "version": 1,
  "schemaVersion": 1,
  "platform": "jimeng",
  "project": "夜班便利店",
  "episodes": [{
    "id": "ep01",
    "number": 1,
    "name": "还没到点",
    "shots": [{
      "shotId": "s01",
      "durationSeconds": 5,
      "framing": "中景",
      "scene": "counter",
      "locationId": "counter",
      "characterIds": ["lin-qiao", "chen-mo"],
      "propIds": ["receipt"],
      "storyTime": {"start": 118, "end": 119},
      "prompt": "人物一致性锁定：林乔（发型=齐耳黑色直发）\n……"
    }]
  }]
}
```

同一项目输入与选项产生逐字节一致的文件。重新导出会替换同名包。文件先写入输出目录下的临时文件，再逐个替换目标包。导出前读取结构与镜头所需的资料卡，发现缺失引用会报告字段。连戏诊断可单独运行 `changji check`。

## 分镜 CSV

`--shot-list` 会额外生成一份 `shots.csv`。使用 `--episode ep02` 时生成 `shots-ep02.csv`，只包含该集镜头。多个平台共用一份分镜表。`--out` 同时控制提示词和 CSV 的输出目录。

表格按剧集和镜头顺序排列。每行包含剧集、镜头、场次、景别、时长、地点 ID、角色 ID、道具 ID、动作、对白、机位、接续说明、故事起止分钟、服装与妆容、道具进出、源文件和画面提示。同一格内多个角色或道具 ID 用顿号分隔。CSV 使用带 BOM 的 UTF-8，便于在常见电子表格软件中打开。会被识别成公式的文本单元格加单引号前缀。

## 角色一致性卡

Markdown 默认附带 `characters-lock.md`。文件按角色 ID 排序，每个角色提供正式姓名、别名和可整段复制的固定外观。分集服化按场次与镜头列出，包含服装、妆容和已填写的换装原因。相同服化会合并列出对应镜头，缺失项标为「待补充」。

使用 `--episode ep02` 时，文件名为 `characters-lock-ep02.md`，只包含本集登记或出镜的角色。使用 `--no-characters-lock` 可省略配套文件。需要机器读取时，可用 `--format json --characters-lock` 生成 `characters-lock.json`，其中 `wardrobe` 列出分集的场次、镜头和服化记录。项目尚未添加镜头时，可运行 `changji export ./my-show --characters-lock` 单独生成卡片。

## 随提示词包交付项目报告

```sh
changji check ./my-show --strict
changji report ./my-show --out exports/report.md
changji export ./my-show --platform all --shot-list --characters-lock
```

`report` 生成用于评审的中文 Markdown，包含项目规模、角色、分集时长和当前诊断。`report --out` 接受单个文件路径，`export --out` 接受提示词包的目录。在交付前用 `check --strict` 核对外观、地点及动作问题。草稿中的空 `action` 仍可读取，分镜 CSV 的动作列相应留空。[命令手册](commands.md) · [写作工作流](workflow.md)

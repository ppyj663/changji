# 提示词导出

```sh
changji export ./my-show --platform all
changji prompt ./my-show -p kling,doubao -e ep02 -f json -o review --shot-list
```

默认从 `changji.yaml` 读取平台列表，导出 Markdown 到项目目录内的 `exports/`。相对的 `--out` 路径以项目根目录为准，也可传绝对路径。

| 平台 | 标识 | 模板侧重点 |
| --- | --- | --- |
| 即梦 | `jimeng` | 人物一致性、动作节拍和构图 |
| 可灵 | `kling` | 主体外观、环境、机位和镜头运动 |
| 小云雀 | `xiaoyunque` | 分镜片段、剧情动作和整片风格 |
| 豆包 | `doubao` | 明确的单镜头任务、画面要求和核对项 |

每条提示词使用镜头景别、时长、角色、地点、在场道具、动作和可选对白。角色姓名及固定外观取自其资料卡 `appearanceLock`，镜头 `appearance` 用于检查；角色项中的 `clothing` 和 `makeup` 作为当镜头补充。全场风格来自 `bible/style.md`。平台模板输出可复制的文案，供在对应平台填写提示词。

## 文件名和格式

- 导出全项目时形如 `prompts-jimeng.md`。
- 导出指定集时形如 `prompts-jimeng-ep02.json`。
- Markdown 按剧集、镜头分组，提示词位于可整段复制的纯文本代码块。
- JSON 按以下结构保存，`version` 是导出格式版本。

```json
{
  "version": 1,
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
      "prompt": "人物一致性锁定：林乔（发型=齐耳黑色直发）\n……"
    }]
  }]
}
```

重新导出会替换同名包。文件先在输出目录下写入临时文件，再逐个替换目标包。导出前会解析结构并解析镜头所需的资料卡，发现缺失引用会报告字段。连戏诊断可单独运行 `changji check`。

## 分镜 CSV

`--shot-list` 会额外生成一份 `shots.csv`。使用 `--episode ep02` 时生成 `shots-ep02.csv`，只包含该集镜头。多个平台共用一份分镜表。`--out` 同时控制提示词和 CSV 的输出目录。

表格按剧集和镜头顺序排列。每行包含剧集、镜头、场次、景别、时长、地点 ID、角色 ID、道具 ID、动作、对白和画面提示。同一格内多个角色或道具 ID 用顿号分隔。CSV 使用带 BOM 的 UTF-8，便于在常见电子表格软件中打开。会被识别成公式的文本单元格加单引号前缀。

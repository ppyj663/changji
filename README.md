# 场记 / changji

场记 0.5.0 是一款离线短剧制作 CLI。一句创意就能生成含设定、角色、分集剧本和逐镜动作对白的场记项目。用 YAML 和 Markdown 编辑项目，检查连戏并逐条审改，再导出即梦、可灵和通用分镜提示词。

## 从一句创意开始

```powershell
changji draft .\my-show --idea "凌晨便利店里，一个客人怎么也不走" --episodes 8 --genre 悬疑
changji check .\my-show
changji review .\my-show
changji fix .\my-show --dry-run
changji export .\my-show --platform jimeng,kling,generic
```

`draft` 完全在本地运行，无需 API Key。默认生成 8 集，可选 4–12 集。生成后从 `bible/synopsis.md` 看全剧梗概，从 `episodes/ep01/script.md` 看第一集动作和对白。`check` 查引用、连戏和术语。`review` 可逐条接受安全修复，批量修复可用 `fix --yes` 写入。导出结果在 `my-show/exports/`。

已有中文剧本时，用 `changji import .\剧本.md .\my-show` 建项目，再运行相同的检查和导出命令。[剧本导入](docs/import.md)

---

## 一眼看懂

示例 **《凌晨四点十七分》** 有 10 集、8 个角色、70 个镜头，包含外观漂移、角色名写错、道具进出、时间线冲突和词表混用。运行 `changji review ./examples/four-seventeen` 可逐条看诊断和分镜上下文。

```text
PS> changji check .\examples\four-seventeen
检查完成：13 个错误，32 个警告，0 条提示。
```

![changji check 终端演示](docs/assets/check-demo.png)

完整输出见 [`docs/assets/check-demo.txt`](docs/assets/check-demo.txt)。下面是摘录：

```text
[character.appearance_drift] error episodes/ep01/shots.yaml
  “许知微”的发型记作“齐肩烫卷发”，已记录为“齐耳黑色直发”。
[prop.appear_disappear] warn episodes/ep01/shots.yaml
  道具“防水回执袋”在镜头 s03 中无故消失。
[character.name_inconsistency] warn episodes/ep02/shots.yaml
  “沈林”未登记为角色“沈临”的姓名或别名。
[timeline.conflict] error ...
[glossary.term_inconsistency] warn ...
  “交接大厅”应写作“河岸中心客服台”。
```

---

## 安装（Windows，一两步）

需要已安装 **Node.js 22.13+**。在仓库根目录打开 PowerShell：

```powershell
git clone https://github.com/ppyj663/changji.git
cd changji
.\install.ps1
```

脚本会检查 Node、安装依赖、构建，并把 `changji` 放进用户 PATH（新开终端后可直接用）。当前会话也可立即：

```powershell
& "$env:LOCALAPPDATA\changji\bin\changji.cmd" --version
```

源码目录里还可以直接：

```powershell
.\bin\changji.cmd --help
```

> 开发构建（`pnpm install` / `pnpm build`）见文末。没有做 npm 发布。

---

## 从现有剧本开始

```powershell
changji import .\examples\scripts\凌晨四点十七分.md .\my-show
changji check .\my-show
changji review .\my-show
changji fix .\my-show --dry-run
changji export .\my-show --episode ep01 --platform jimeng,kling,generic
```

导入样例会根据人物小传识别「小许」和「ZHOU JING」的正式角色，并为防水回执袋等道具建卡。样例留了一处待补地点，也有相邻镜头的道具进出需要核对。审阅时按 `a` 接受当前安全修复、`s` 跳过、`i` 忽略、`q` 退出。旧项目可在 `.gitignore` 加上 `.changji/`，把忽略状态留在本机。

在 `my-show/exports/` 打开对应平台的 `prompts-*-ep01.md`，复制目标镜头的代码块。用 `characters-lock-ep01.md` 核对固定外观和本集服化，补齐标为「待补充」的制作信息。自动检查适合在每次修改后复跑。

体验完整的十集示例时，可先列出当前第一条待审阅问题。

```powershell
changji check .\examples\four-seventeen
changji review .\examples\four-seventeen --once
```

小示例仍保留：`examples/night-shift`（《夜班便利店》）、`examples/orbital-repair`（《轨道维修工》）。

---

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `draft [路径] --idea <创意>` | 从一句创意离线生成完整短剧项目 |
| `import <剧本> [目录]` | 从普通剧本生成场记项目 |
| `check [路径]` | 连戏 / 一致性检查（`--format json`） |
| `review [路径]` | 逐条审改（`--once` 看下一条，`--json` 取列表） |
| `fix [路径]` | 预览或应用安全修复（默认 dry-run，`--yes` 写入） |
| `export [路径]` | 导出即梦、可灵、通用等提示词及角色一致性卡 |
| `watch [路径]` | 保存后自动复查 |
| `report [路径]` | 中文 Markdown 项目报告 |
| `add` / `generate` / `show` | 增补角色、剧集、镜头、道具、地点、词表 |
| `init -t night-shift\|orbital-repair\|empty` | 从模板脚手架 |
| `doctor` / `stats` / `rules` | 环境体检、时长统计、规则清单 |

[命令手册](docs/commands.md) · [工作流](docs/workflow.md) · [剧本导入](docs/import.md) · [提示词导出](docs/exports.md) · [项目格式](docs/project-format.md)

---

## 它检查什么

内置十多条可开关规则，例如：外观漂移、名字不一致、时间线冲突、道具进出、词表统一、景别跳切、对白说话人、未登记道具提及、地点遗漏、服装跳变等。每条诊断带错误码、文件位置和中文修复建议。

---

## 开发构建

```powershell
pnpm install
pnpm build
pnpm test
pnpm typecheck
pnpm lint
node .\packages\cli\dist\index.js --help
```

VS Code 扩展骨架在 `extensions/vscode/`，可本地打包 VSIX（见扩展 README）。

## 许可

MIT

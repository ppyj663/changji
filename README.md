# 场记 / changji

**把一份普通剧本丢进去，立刻看见连戏问题。**

场记是本地优先的命令行工具。它把角色、道具、词表和分镜收成 Git 友好的文件夹，然后像场记员一样核对：谁的发型变了、钥匙怎么凭空出现、同一时间线怎么倒着走、剧本里的叫法为什么前后不一。

不联网。不强迫你手写一堆 YAML 才能开始——先 `import` 再 `check`。

---

## 一眼看懂

仓库里的门面示例是十集乱稿 **《凌晨四点十七分》**：8 个角色、70 个镜头、故意埋下外观漂移、名字写错、道具进出、时间线冲突、词表混用等真实问题。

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

## 快速开始：导入 → 检查

```powershell
changji import .\examples\scripts\凌晨四点十七分.md .\my-show
changji check .\my-show
changji report .\my-show
```

`import` 读中文 Markdown / 纯文本 / 简化 Fountain（场次、角色：台词、【镜头】、△动作、INT./EXT. 等），自动生成角色卡、剧集和镜头骨架。

想直接看「埋雷」后的打击力：

```powershell
changji check .\examples\four-seventeen
changji stats .\examples\four-seventeen
```

小示例仍保留：`examples/night-shift`（《夜班便利店》）、`examples/orbital-repair`（《轨道维修工》）。

---

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `import <剧本> [目录]` | 从普通剧本生成场记项目 |
| `check [路径]` | 连戏 / 一致性检查（`--format json`） |
| `fix [路径]` | 预览或应用安全修复（默认 dry-run，`--yes` 写入） |
| `export [路径]` | 导出即梦 / 可灵 / 小云雀 / 豆包提示词 |
| `watch [路径]` | 保存后自动复查 |
| `report [路径]` | 中文 Markdown 项目报告 |
| `add` / `generate` / `show` | 增补角色、剧集、镜头、道具、地点、词表 |
| `init -t night-shift\|orbital-repair\|empty` | 从模板脚手架 |
| `doctor` / `stats` / `rules` | 环境体检、时长统计、规则清单 |

完整说明：[命令手册](docs/commands.md) · [导入与工作流](docs/workflow.md) · [规则手册](docs/rules.md) · [项目格式](docs/project-format.md)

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
node .\packages\cli\dist\index.js --help
```

VS Code 扩展骨架在 `extensions/vscode/`，可本地打包 VSIX（见扩展 README）。

## 许可

MIT

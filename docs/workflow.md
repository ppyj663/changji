# 从建档到审片

## 从创意到可审阅的短剧

```sh
changji draft ./night-story --idea "凌晨便利店里，一个客人怎么也不走" --episodes 8 --genre 悬疑
changji check ./night-story
changji review ./night-story
changji fix ./night-story --dry-run
changji export ./night-story --platform jimeng,kling,generic --shot-list
```

打开 `bible/synopsis.md` 核对一句话故事和全季的开端、反转、抉择和结局。`characters/` 记录人物关系和固定外观，`bible/world.md` 和 `bible/style.md` 记录故事规则和拍摄语气。每集的 `episode.yaml` 含纪要和收尾，`script.md` 可供通读，`shots.yaml` 用于检查和导出逐镜动作、对白和服装。改写一段镜头时，记得同步对应剧本。新增人物或道具时，在资料卡、本集清单和相关镜头中登记。

从文件读创意可用 `--idea-file ./idea.txt`。本地生成会根据创意匹配故事结构，并沿主题编排主线和支线。详细选项和写入规则见命令手册。[`draft` 命令](commands.md#draft)

## 导入、检查、审改和导出

如果你手里已经有中文剧本或分镜稿，不必先手写 YAML：

```sh
changji import ./examples/scripts/凌晨四点十七分.md ./my-show
changji check ./my-show
changji review ./my-show
changji fix ./my-show --dry-run
changji export ./my-show --episode ep01 --platform jimeng,kling,generic
```

`import` 会生成角色、地点、道具、剧集和分镜。打开导入的 `characters/`，确认姓名、别名和 `appearanceLock`。场次标题没有地点时，可以先用 `add location` 建卡，然后把地点 ID 登记到剧集和镜头。道具进出问题在 `shots.yaml` 中核对，必要时填写 `propChanges`。补齐服装和妆容后，分集角色卡就能用作生成参考。

在十集示例里体验完整的诊断队列。

```sh
changji check ./examples/four-seventeen
changji review ./examples/four-seventeen
changji review ./examples/four-seventeen --once
```

---
## 建立项目与设定

```sh
changji init ./radio-room --template empty
cd ./radio-room
```

在 `changji.yaml` 里把标题改成《最后一次通话》。在 `bible/synopsis.md` 写清第一集需要完成的事件，在 `bible/world.md` 写清谁能进入通话室以及录音的使用限制，在 `bible/style.md` 给出光线、镜头和声音方面能落实的说明。空模板里的标题会触发 `bible.stub` 提示。想先从可运行的项目练习，可以选择 `night-shift` 或 `orbital-repair`。

## 登记资料并排镜头

```sh
changji add character ling --name 罗玲 --alias 小罗 --appearance "发型=短黑发"
changji add location studio --name 通话室 --description "桌上只有有线话筒和纸质值班本。"
changji add prop logbook --name 值班本
changji add glossary 登记册 值班本
changji add episode ep01 --number 1 --title "第一次通话"
```

先在 `episodes/ep01/episode.yaml` 填入 `characters: [ling]`、`locations: [studio]`、`props: [logbook]`。如果计划用两个 5 秒的镜头，设置 `targetDuration: 10`。在 `script.md` 写场次、动作和对白，可以用 `【道具：值班本】` 标记制作需要核对的物件。

```sh
changji add shot ep01 --scene opening --location studio --character ling --action "罗玲翻开桌上的值班本。"
changji add shot ep01 --scene opening --location studio --character ling --framing 近景 --action "罗玲按下话筒的通话键。"
```

在 `shots.yaml` 中为值班本出镜的镜头填写 `props: [logbook]`。道具在同一场次增减时，用 `propChanges` 记录进出画的原因。如果要先排分镜数量，`generate shots ep01 --count 2` 可以批量建镜头骨架，随后逐条填 `action`。

## 检查、预览并复查

```sh
changji doctor
changji check
changji review
changji fix --dry-run
changji fix --yes
changji check --strict
```

先处理 `doctor` 的格式问题，再用 `review` 查看每条内容诊断所在的镜头或正文。按 `a` 接受当前安全修复，按 `s` 暂时跳过，按 `i` 保存忽略状态。其余问题按显示的文件和行号手动修改。批量处理时先看 `fix --dry-run`，确认后运行 `fix --yes`。工作期间可在另一个终端运行 `changji watch`，保存后自动复查。脚本可用 `review --json` 获取当前队列和 `check --strict` 判断是否通过。[命令与退出码](commands.md) · [修复范围](fix.md)

## 交付评审材料

```sh
changji report --out exports/review.md
changji export --episode ep01 --platform jimeng,kling,generic --shot-list
```

把 `exports/review.md` 用于核对角色、时长和未解决的诊断，把 `exports/shots-ep01.csv` 用于审片排表。先在 `exports/characters-lock-ep01.md` 核对角色固定外观、对应场次的服化和换装原因，再从 `exports/prompts-kling-ep01.md` 或另一个平台文件复制目标镜头的提示词。需要五套模板时可用 `--platform all`。[导出格式](exports.md)

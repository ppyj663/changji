# 从建档到审片

## 最快路径：导入普通剧本

如果你手里已经有中文剧本或分镜稿，不必先手写 YAML：

```sh
changji import ./examples/scripts/凌晨四点十七分.md ./my-show
changji check ./my-show
changji report ./my-show
```

`import` 会识别「第 N 集」、场次、角色台词、【镜头】、△动作，以及简化 Fountain 场景标题。导入后可再 `add` / `fix` 补外观锁和词表。

想直接体验「乱稿被查出来」的打击力，可对门面示例运行：

```sh
changji check ./examples/four-seventeen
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
changji fix --dry-run
changji fix --yes
changji check --strict
```

先修复 `doctor` 提示的格式问题，再处理 `check` 的内容诊断。确认 `fix` 预览后应用写入。词表、角色外观和证据充分的同场漏填地点可以自动调整，其余诊断按文件和行号手动核对。工作期间可在另一个终端运行 `changji watch`，保存修改后会自动复查。脚本里可用 `changji watch --once --strict` 检查一次并获取退出码。[命令与退出码](commands.md) · [修复范围](fix.md)

## 交付评审材料

```sh
changji report --out exports/review.md
changji export --episode ep01 --platform kling --shot-list --characters-lock
```

把 `exports/review.md` 用于核对角色、实际与目标时长及未解决的诊断。`exports/shots-ep01.csv` 可用于审片排表，`exports/prompts-kling-ep01.md` 提供逐镜头提示词，`exports/characters-lock-ep01.md` 便于核对角色参考素材。切换制作平台时可使用 `--platform all` 生成全部提示词包。[导出格式](exports.md)

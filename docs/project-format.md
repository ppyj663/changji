# 项目格式 v1

场记使用 UTF-8 文本。id 可以用小写英文字母、数字、下划线和短横线，以字母或数字开头。同类资料卡的 id 唯一。角色姓名和别名可用中文。文件名可以不同于 id，引用时始终填 id。

## 项目配置

```yaml
version: 1
title: 夜班便利店
rules:
  character.name_inconsistency:
    enabled: true
    severity: info
  prop.appear_disappear: false
  shot.framing_jump: {maxStep: 3, checkReverseAngle: true}
export:
  platforms: [jimeng, kling]
```

`version` 与 `title` 必填。省略规则时按内置级别启用全部规则。规则可用布尔值简写，也可单独设置 `enabled` 和 `severity`。省略导出平台时使用 `jimeng`、`kling` 和 `generic`。还可配置 `xiaoyunque` 和 `doubao`。

CLI 0.5.0 继续读取 `version: 1`。`bible/synopsis.md`、`bible/world.md` 和 `bible/style.md` 分别记录梗概、世界设定和美术基调。`doctor` 会提示缺少或留空的设定页，`check` 会提示已有页面中的占位正文。[规则配置](rules.md)

## 人物、地点和道具

`characters/`、`locations/` 和 `props/` 的资料卡支持 `.yaml`、`.yml` 或 `.md`。Markdown 卡在开头两行 `---` 之间填写同样的 YAML，后接可自由写作的正文。

地点和道具卡需要 `id`、`name`，可填写 `description`。角色卡需要 `id`、`name` 和非空的 `appearanceLock`。另可填写 `aliases`、`description`、`personality` 以及 `relationships`。角色关系的 `character` 填角色 id，`description` 描述关系。

```yaml
id: lin-qiao
name: 林乔
aliases: [小乔]
appearanceLock:
  发型: 齐耳黑色直发
  标记: 右眉尾有一道浅疤
personality: 遵守规矩，体贴藏在行动里。
relationships:
  - character: tang-yi
    description: 熟悉她的下班时间。
```

用相同外观属性名在镜头中记录固定外观。新增过往或舞台妆容时，优先填写镜头的 `makeup` 和 `changeReason`。

## 剧集

每个 `episodes/<目录>` 里有一份 `episode.yaml`，可另放 `script.md`。必填 `id`、正整数 `number`、`name`。可填写 `description`。建议显式列出本集 `characters`、`locations`、`props`。这些清单使用资料卡的 id，省略时视为空列表。

```yaml
id: ep01
number: 1
name: 还没到点
characters: [lin-qiao]
locations: [counter]
props: [receipt]
timeline: {start: 118, end: 125, track: main}
targetDuration: 22
```

`timeline` 可省略。起止单位是故事世界里的分钟，使用同一时间零点；可用负数表示零点前的内容，允许小数。跨午夜时保持时间持续累加。时间轨默认 `main`，各轨独立检查同轨剧集。 `targetDuration` 的单位为成片秒数，可省略。

## 镜头

每集选择一种镜头存储方式。

- `shots.yaml` 包含一个 `shots` 列表，数组顺序就是镜头顺序。
- `shots/` 中每个 YAML 文件直接放一条镜头记录，按文件名排序，建议补齐位数，如 `001.yaml`。

`action` 写明本镜可见的动作或画面。草稿可先留空，`check` 会把遗漏和占位值定位为 `shot.missing_action`。

```yaml
shots:
  - id: s01
    duration: 5
    framing: 中景
    cameraAngle: 轴线左侧
    scene: counter
    location: counter
    storyTime: {start: 118, end: 119}
    characters:
      - id: lin-qiao
        name: 林乔
        appearance: {发型: 齐耳黑色直发}
        clothing: 深绿围裙配米色衬衫
        makeup: 素颜
    props: [receipt]
    propChanges:
      - prop: receipt
        action: enter
        reason: 顾客把小票递到柜台。
    action: 林乔低头看小票。
    dialogue: "林乔：还没到点。"
    prompt: 焦点落在台面水迹上。
```

每集镜头 `id` 唯一。`duration`（成片秒数）和 `framing` 必填。其余字段按镜头需要填写。

| 字段 | 用法 |
| --- | --- |
| `scene` | 连续场次标识。相邻镜头用同一个值时延续道具和服装状态，省略时为 `main`。 |
| `location` | 填写已建卡并列入本集的地点 id。场次内遗漏、整段缺失和无效值由规则检查。 |
| `cameraAngle` | 机位或方位描述，可省略。用 `轴线左侧`、`轴线右侧` 表示相对轴线的方位。 |
| `cutReason` | 说明当前镜头如何接上一镜，填写后允许该处有意跳切，并一起导出。 |
| `storyTime` | 与所在剧集时间线同单位的起止分钟，可省略。 |
| `characters` | 出镜角色列表，角色 `id` 必填，`name` 用于检查姓名标注。`appearance` 写固定属性的镜头描述。 |
| `clothing`、`makeup` | 当前角色服装、妆容，写在对应角色项下。 |
| `changeReason` | 写在对应角色项下，解释该镜头发生的服装或妆容变化。 |
| `props` | 镜头结束时仍处于当前场次连戏状态的道具 id，包含暂时在画外但仍在场的道具。省略视为空列表。 |
| `propChanges` | 道具 `prop`、`action`（`enter` 或 `exit`）、`reason`。写在变化发生的镜头。 |
| `dialogue` | 台词文本。用 `姓名：台词` 标注说话人，多人对白可用 YAML 多行字符串，每行一个标签。 |
| `prompt` | 自由文本，用于记录构图、灯光、轨迹等镜头指令。 |

## 术语和正文

把术语录入 `glossary/terms.yaml` 的 `terms` 列表。

```yaml
terms:
  - preferred: 热饮柜
    variants: [热柜, 暖饮箱]
```

该规则扫描 `bible/` 顶层 Markdown、各集 `script.md` 正文，以及镜头的 `action`、`dialogue`、`prompt`。 `bible/style.md` 也供提示词导出使用。

在剧本写 `【道具：黄铜钥匙】` 或 `【道具：brass-key】` 可标记需要出现在制作清单上的道具。道具建卡后，将 id 加入本集 `props`，出现在镜头中时也加入该镜头的 `props`。

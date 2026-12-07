# 规则手册

`changji rules` 显示全部 16 条规则、默认级别和修复建议。传入项目路径时还显示生效配置。`check --format json` 的每条诊断包含 `code`、`severity`、`source`、`message`、`suggestion`。文件路径相对项目根目录，行列从 1 开始，字段中的数组下标从 0 开始。YAML 字段缺失时定位到所在对象。JSON 输出和退出码见[命令手册](commands.md)。

```yaml
rules:
  character.appearance_drift: {enabled: true, severity: error}
  prop.appear_disappear: {severity: info}
  character.name_inconsistency: false
  shot.framing_jump: {maxStep: 4, checkReverseAngle: true}
```

## `character.appearance_drift` · error

按角色 id 和属性名比对镜头 `appearance`。角色卡的 `appearanceLock` 优先；卡上缺少该属性时，以首次记录作为基准。比较会归一化全半角、英文大小写和连续空白。

例如将同一角色的“齐耳黑色直发”和“齐肩卷发”统一为角色卡描述。把临时服装、妆容分别移到 `clothing`、`makeup`。

## `character.name_inconsistency` · warn

检查不同角色的正式姓名与别名冲突，并检查镜头可选的 `characters[].name`。第一次使用的已登记标注作为基准，后续写成另一个别名会提示。自由对白称呼可写在 `dialogue`。

例如一集把同一角色标为“林乔”，另一集的镜头卡写“小乔”。选择一种镜头卡标注统一使用，并把需要保留的称呼登记为别名。

## `timeline.conflict` · error

同一 `timeline.track` 的剧集按 `number` 检查起止时间。集内所有已填写 `storyTime` 的镜头按镜头顺序检查。结束必须晚于开始，相邻区间可共用边界。剧集时间范围合法时，镜头也必须落在范围内。

例如同轨下一集开始于 122 分钟，前一集结束于 125 分钟。核对时间或为独立叙事线指定另一轨。确实需要以多个镜头描述同一瞬间时，可只给其中一个镜头标注该段时间。

## `prop.appear_disappear` · warn

同一连续场次以首镜头清单为基准。后续镜头逐一比较当前 `props` 与前一镜头。新增或移除必须有类型匹配的 `propChanges`，进出记录也必须与清单状态一致。场次标识改变时建立新基准。

例如钥匙从柜下被拿出，当前镜头的 `props` 新增其 id，同时填写 `{prop: brass-key, action: enter, reason: 从柜下取出}`。如果钥匙只是暂时出画，保留其连戏在场状态。

## `glossary.term_inconsistency` · warn

以词表的字面值查找替代写法，区分大小写。较长匹配优先，避免误报推荐词里已经正确的片段。英数字词限制词边界。对 Markdown 正文定位行列，对镜头文案定位字段。

例如把“热柜”统一替换为“热饮柜”。确实要保留某个写法时，将其从对应 `variants` 移除。

## `shot.duration_anomaly` · warn

单镜头建议在 0.5 至 15 秒之间，包含两端。若设置 `targetDuration`，总时长与目标差值超过 2 秒和目标的 20% 中较大的值时提示。 `duration` 的格式必须是有限正数，格式错误会在规则运行前单独报告。

例如把误填为 5000 的毫秒值改成 5 秒。若作品需要大量长镜头，可在该项目调整规则级别。

## `episode.missing_refs` · error

剧集角色、地点、道具清单与镜头的相关 id 均须对应资料卡。出镜角色、地点、镜头道具和进出道具也要列入本集清单。镜头 `location` 的空白和未知 id 由 `location.undefined_in_shot` 报告。

例如新增镜头道具“旧小票”后，建立形如 `id: receipt` 的道具卡，将 `receipt` 同时录入镜头和 `episode.yaml` 的 `props`。

## `continuity.clothing` · warn

同一连续场次内，按角色记录最近的服装和妆容。镜头没填写某个值时保留已有状态，角色暂时离开画面也会保留。同场次里发生变化须在当前角色项写 `changeReason`。

例如角色脱掉雨衣时可填写 `changeReason: 进入店里后脱下湿雨衣`，并更新 `clothing` 为雨衣内的外套。

## `location.missing` · warn

相邻镜头的 `scene` 相同且其中至少一个写了 `location` 字段时，该连续场次内省略 `location` 的镜头会被标记。同一个 `scene` 标识在中断后再次出现时会开始新的连续场次。

例如柜台的中景已填写 `location: counter`，随后同场次的柜台特写也可以填写 `counter`。每个镜头的地点各自用于提示词导出。

## `dialogue.orphan_speaker` · warn

检查镜头 `dialogue` 各行开头的 `姓名：台词` 或 `姓名: 台词`。姓名、已登记别名及角色 id 都可作为标签。出镜角色和只在本集角色清单中登记的画外音角色均可说话。`旁白` 是内置标签，普通叙述可以直接写成无标签的文本。

例如镜头写了 `贺扬：我是贺央。`，核对角色卡后应把开头的说话人标签改为 `贺央`。

## `shot.framing_jump` · warn

在同一场次和地点比较相邻镜头。景别从远到近依次是大远景、远景、全景、中景、近景、特写、大特写。可识别带修饰词的景别，如“低机位近景”。默认允许相差 3 档。可用 `rules.shot.framing_jump.maxStep` 设为 0 至 6。`cameraAngle` 在“轴线左侧”和“轴线右侧”之间直接切换时也会提示，可用 `checkReverseAngle: false` 关闭这部分检查。

例如大远景直接切到大特写时，可在中间加一个近景。剪辑需要有意跳切时，在后一镜的 `cutReason` 填写原因。

## `character.unused` · info

统计剧集角色清单、镜头角色、其他角色的关系引用，也在剧本、设定、镜头动作和对白中查找正式姓名或别名。预留人物可能触发该提示，可按项目需要关闭此规则。

例如新建了“值班员”卡，该角色被列入第一集或在正文写到其已登记别名“值守”后，即算已使用。

## `location.undefined_in_shot` · error

标记显式空白的 `location`、未知地点 id，以及连续场次中所有镜头都省略了 `location` 的情况。有地点字段的场次中，个别镜头遗漏字段由 `location.missing` 报告。地点存在但未列入本集时，查看 `episode.missing_refs`。

例如 `location: ""` 或 `location: outer-ghost` 会触发。改用已建卡并已列入本集的 id，例如 `location: outer-ring`。

## `prop.unregistered_mention` · warn

使用 `【道具：道具名】` 或 `【道具：prop-id】` 标记制作需要核对的物件。显式标记可以识别未建卡道具，正文也会查找现有道具卡的正式名称，并检查本集 `props` 是否已登记。按每集每个名字只报告首处，自由文本中的陌生名词需要显式标记才能识别。

例如剧本写 `【道具：青瓷碗】`。在 `props/` 建卡并把卡片 id 加入 `episode.yaml` 后即可消除提示。

## `shot.missing_action` · warn

镜头 `action` 省略、留空或只写“待补充镜头动作。”、“待定”、`TODO` 等占位时发出警告。草稿仍可读取；填写实际可见的动作、静态画面或空镜信息后，警告消失。数组、数字等类型错误仍由格式校验报告。

例如在静止镜头写 `action: 空柜台上的值班灯仍亮着。`。

## `bible.stub` · info

已有的 `bible/*.md` 正文至少应包含 20 个字母或数字。中文、英文和数字都计数，Markdown ATX 标题、HTML 注释、已识别的整行占位和标点不计数。诊断定位在正文起始行。缺少必要的设定文件时可用 `doctor` 查看。

例如在 `bible/world.md` 具体说明谁能进入维修舱，以及值班人员如何确认通话来源。

## 格式诊断

`project.invalid_yaml`、`project.invalid_field`、`project.duplicate`、`project.missing_front_matter` 和 `episode.shot_sources_conflict` 来自读取与校验层。 `project.unknown_rule` 表示配置引用了未注册规则。这些诊断级别为 `error`。修复结构问题后，可重新运行完整连戏检查。

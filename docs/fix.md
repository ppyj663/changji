# 自动修复

`changji fix` 按项目规则配置生成预览，每条改动显示文件、字段或正文行号及原值。审核后用 `--yes` 确认写入，再用 `check --strict` 复查。

```sh
changji init ./practice --template night-shift
changji fix ./practice --dry-run
changji fix ./practice --yes
changji check ./practice --strict
```

可在 `review` 中逐条接受，下列修复也可以用 `fix` 批量预览和应用。

- `glossary.term_inconsistency` 按词表把可确认的变体换成推荐词。覆盖 `bible/` 和 `script.md` 的普通正文，以及直接写入镜头 `action`、`dialogue`、`prompt` 的 YAML 字符串。已登记的字母数字类变体支持整词的半角或全角写法，涉及多个推荐词时保留原写法供核对。Markdown 前置元数据、代码、链接和注释等由作者手动编辑。
- `character.appearance_drift` 用角色卡里已登记的同名 `appearanceLock` 属性对齐镜头 `appearance`。只有镜头之间出现冲突或锁定值仍待补充时，由作者确认统一的外观。
- `character.name_inconsistency` 在镜头角色 ID 与姓名或已登记别名能唯一对应时，把不一致的 `characters[].name` 改为正式姓名。拼写猜测和有歧义的姓名由作者核对。
- `dialogue.orphan_speaker` 将可唯一匹配到本镜头或本集角色的说话人标签，例如大小写不一致的 ID 或别名，改为正式姓名。冒号后的台词保持原样，除非命中项目明确录入的词表映射。缺少角色登记或存在歧义时需要手动核对。
- `location.missing` 填补同一连续场次中被相同地点夹住的漏填镜头。场次内所有已填写的地点都须一致，且该地点已有资料卡并列入本集 `locations`。场次首尾、显式空值、地点冲突和全场缺失均需手工核对。清单与独立镜头文件都支持此修复。

修复尊重各自的规则开关，跳过需要改动的 YAML 别名、锚点及标签。受保护内容可能仍有检查诊断。写入保留 YAML 注释和未建模字段，格式可能随 YAML 库重排。每份文件单独临时写入再替换，操作中断后可重新预览剩余改动。

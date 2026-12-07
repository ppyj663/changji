# 自动修复

`changji fix` 按项目规则配置生成预览，每条改动显示文件、字段或正文行号及原值。审核后用 `--yes` 确认写入，再用 `check --strict` 复查。

```sh
changji init ./practice --template night-shift
changji fix ./practice --dry-run
changji fix ./practice --yes
changji check ./practice --strict
```

当前支持三种自动修复。

- `glossary.term_inconsistency` 按词表把可确认的变体换成推荐词。覆盖 `bible/` 和 `script.md` 的普通正文，以及直接写入镜头 `action`、`dialogue`、`prompt` 的 YAML 字符串。保留 Markdown 前置元数据。带代码、链接、HTML 标记、注释或反斜杠的行和代码围栏内的行留给人工核对。
- `character.appearance_drift` 用角色卡里已登记的同名 `appearanceLock` 属性对齐镜头 `appearance`。对于只有镜头之间出现的冲突，先由作者决定是否给角色卡补上锁定。服装、妆容和姓名按诊断手工核对。
- `location.missing` 填补同一连续场次中被相同地点夹住的漏填镜头。场次内所有已填写的地点都须一致，且该地点已有资料卡并列入本集 `locations`。场次首尾、显式空值、地点冲突和全场缺失均需手工核对。清单与独立镜头文件都支持此修复。

修复尊重各自的规则开关，跳过需要改动的 YAML 别名、锚点及标签。受保护内容可能仍有检查诊断。写入保留 YAML 注释和未建模字段，格式可能随 YAML 库重排。每份文件单独临时写入再替换，操作中断后可重新预览剩余改动。

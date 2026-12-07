# 从零写一集

从空项目开始，写一段开场，导出第一个镜头。以下命令在仓库根目录执行。源码构建后可把 `changji` 换成 `node packages/cli/dist/index.js`。[安装与构建](../README.md#安装)

## 1. 创建项目与资料卡

```sh
changji init ./my-show --empty
```

把 `my-show/changji.yaml` 的 `title` 改为“雨后”。建立 `my-show/characters/lin.yaml`，在角色卡里固定反复出镜的外观。

```yaml
id: lin
name: 林乔
appearanceLock:
  发型: 齐耳黑色直发
```

建立 `my-show/locations/store.yaml`，把可复用的场景写进地点卡。

```yaml
id: store
name: 深夜便利店
description: 雨水沿着玻璃门往下淌。
```

## 2. 写剧本和分镜

新建 `my-show/episodes/ep01/episode.yaml`，登记本集出场的角色和地点。

```yaml
id: ep01
number: 1
name: 最后一位顾客
characters: [lin]
locations: [store]
targetDuration: 5
```

在同目录新建 `script.md`，可以从一段动作和一句对白开始。

```markdown
林乔刚要熄灯，门铃响了。

林乔：还营业呢，进来吧。
```

再新建 `shots.yaml`。镜头用资料卡的 `id` 引用既有设定，`duration` 以秒为单位。

```yaml
shots:
  - id: s01
    duration: 5
    framing: 中景
    scene: opening
    location: store
    characters: [{id: lin}]
    action: 林乔松开灯的开关，转头望向玻璃门。
    dialogue: "林乔：还营业呢，进来吧。"
```

## 3. 检查并导出

```sh
changji doctor ./my-show
changji check ./my-show --strict
changji stats ./my-show
changji export ./my-show --platform jimeng --episode ep01 --shot-list
```

检查通过后，统计应显示 1 集、1 个镜头、5 秒。`my-show/exports/` 中的 `prompts-jimeng-ep01.md` 含即梦提示词，`shots-ep01.csv` 可以用电子表格查看。

需要拆分镜头文件时，可以参考《夜班便利店》的第 2 集。[示例分镜](../examples/night-shift/episodes/ep02/shots/)

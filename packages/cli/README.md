# @changji/cli · 场记

场记是本地优先的剧本与短剧制作 CLI。工作目录里的 YAML 和 Markdown 是项目源文件，可以用 Git 跟踪。

```sh
changji --help
changji init ./my-show --template orbital-repair
changji doctor ./my-show
changji check ./my-show --format json
changji fix ./my-show --dry-run
changji export ./my-show --platform all --shot-list --characters-lock
```

默认示例是《夜班便利店》，也可选《轨道维修工》和空骨架。`add` 创建角色、剧集和镜头，`show` 查看卡片与剧集详情。14 条规则在本机检查外观、对白、地点、术语和连戏。提示词导出为可复制的 Markdown 或 JSON，可附上分镜 CSV 和角色锁定卡。

运行环境为 Node.js 22.13 或更新版本。

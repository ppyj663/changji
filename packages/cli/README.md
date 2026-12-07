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

默认示例是《夜班便利店》，也可选《轨道维修工》和空骨架。`add` 创建角色、地点、道具、剧集和镜头，也可追加统一用词。16 条规则在本机检查外观、对白、地点、术语、连戏和草稿完整性。`watch` 在源文件变化后复查，`report` 生成中文 Markdown。提示词导出为可复制的 Markdown 或 JSON，可附上分镜 CSV 和角色锁定卡。

运行环境为 Node.js 22.13 或更新版本。

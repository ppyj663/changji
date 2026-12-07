# @changji/cli · 场记

场记是本地优先的剧本与短剧制作 CLI。工作目录里的 YAML 和 Markdown 是项目源文件，可以用 Git 跟踪。

```sh
changji --help
changji init ./my-show
changji doctor ./my-show
changji check ./my-show
changji export ./my-show --platform all --shot-list
```

默认示例《夜班便利店》包含两处连戏练习。用 `changji init --empty` 创建空骨架。提示词导出为可复制的 Markdown 或 JSON，可附上分镜 CSV。所有命令均可离线运行。

运行环境为 Node.js 22.13 或更新版本。

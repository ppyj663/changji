# @changji/cli · 场记

场记是本地优先的剧本与短剧制作 CLI。工作目录里的 YAML 和 Markdown 是项目源文件，可以用 Git 跟踪。

```sh
changji --help
changji draft ./my-show --idea "凌晨便利店里，一个客人怎么也不走"
changji doctor ./my-show
changji check ./my-show --format json
changji review ./my-show
changji fix ./my-show --dry-run
changji export ./my-show --platform jimeng,kling,generic --shot-list
```

`draft` 离线生成 4–12 集、角色和场景资料、剧本及分镜，无需 API Key。已有中文剧本可用 `import` 转换。`add` 可增补项目资料，`review` 可逐条处理诊断。`watch` 在源文件变化后复查，`report` 生成中文 Markdown。Markdown 导出包含可逐镜复制的提示词和角色一致性卡，也支持 JSON 和分镜 CSV。

运行环境为 Node.js 22.13 或更新版本。

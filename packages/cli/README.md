# @changji/cli · 场记

场记是本地优先的剧本与短剧制作 CLI。工作目录里的 YAML 和 Markdown 是项目源文件，可以用 Git 跟踪。

```sh
changji --help
changji init ./my-show --template orbital-repair
changji doctor ./my-show
changji check ./my-show --format json
changji review ./my-show
changji fix ./my-show --dry-run
changji export ./my-show --platform jimeng,kling,generic --shot-list
```

可先用 `import` 将中文剧本转换为场记项目。默认初始化示例是《夜班便利店》，也可选《轨道维修工》和空骨架。`add` 可增补项目资料，`review` 可逐条处理诊断。`watch` 在源文件变化后复查，`report` 生成中文 Markdown。Markdown 导出包含可逐镜复制的提示词和角色一致性卡，也支持 JSON 和分镜 CSV。

运行环境为 Node.js 22.13 或更新版本。

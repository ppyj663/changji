# 场记 VS Code 扩展骨架

打开 `changji.yaml` 时，本骨架注册“场记 YAML”语言并沿用 VS Code 的 YAML TextMate 高亮。剧集、分镜和资料卡继续使用编辑器原有的 YAML 或 Markdown 模式。字段校验和连戏诊断可用 `changji check` 运行。

安装了 VS Code 命令行后，可从仓库根目录启动扩展开发窗口，再打开 `examples/night-shift/changji.yaml` 查看语言模式。

```sh
code --extensionDevelopmentPath="./extensions/vscode" "./examples/night-shift"
```

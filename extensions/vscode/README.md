# 场记 VS Code 扩展

打开包含 `changji.yaml` 的文件夹后，场记为项目配置和已识别的剧集、分镜、资料卡、词表 YAML 提供高亮。扩展通过离线的场记 CLI 读取磁盘文件，把错误、警告、提示及修复建议放入 VS Code 的“问题”面板。保存项目数据后会自动检查，也可从命令面板运行 **场记：检查项目**。

## 打包与安装

需要 VS Code 1.90 或更新版本、Node.js 22.13 或更新版本，以及打包用的 Python 3（`python` 命令）。扩展目录没有 npm 依赖，打包器使用 Python 标准库。先在仓库根目录构建 CLI，再进入扩展目录打包。

```sh
pnpm build
cd extensions/vscode
npm run package
```

在 VS Code 的“扩展”视图中打开右上角菜单，选择“从 VSIX 安装…”，选中 `extensions/vscode/dist/changji-language-0.2.1.vsix`。也可在扩展目录用命令行安装。

```sh
code --install-extension ./dist/changji-language-0.2.1.vsix
```

VSIX 包含已构建的 CLI 检查入口。运行时使用 `PATH` 上的 `node`，也可在用户设置里填写 `changji.nodePath`。打开已信任的本地工作区并保存文件，或手动运行检查命令。可通过 `changji.checkOnSave` 关闭保存时的检查。执行失败的详情位于“输出”面板的“场记”频道。

## 开发主机

在仓库根目录运行：

```sh
pnpm build
code --extensionDevelopmentPath="./extensions/vscode" "./examples/night-shift"
```

开发主机使用仓库里已构建的 CLI。打开第一集的 `shots.yaml`，编辑器语言显示“场记 YAML”；在“问题”面板可定位外观不一致和词表变体。把《夜班便利店》复制到临时目录后修复并保存，可观察对应诊断消失。

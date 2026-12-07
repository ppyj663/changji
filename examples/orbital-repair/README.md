# 轨道维修工

双环站即将退役，许遥在最后一次出舱时听见一艘消失四年的拖船。示例包含 2 集、8 个镜头，同时使用剧集内镜头清单和独立镜头文件。

在仓库根目录构建后运行：

    node packages/cli/bin/changji.js doctor examples/orbital-repair
    node packages/cli/bin/changji.js check examples/orbital-repair --format json
    node packages/cli/bin/changji.js export examples/orbital-repair --shot-list --characters-lock

第一集剧本有一处词表写法，第二集最后一个镜头的说话人姓名有一处错字。用 `changji fix --dry-run` 预览词表修复，再到对应镜头文件核对角色卡里的姓名。

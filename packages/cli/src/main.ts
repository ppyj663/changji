import { basename, dirname, resolve } from 'node:path';
import { Command, CommanderError } from 'commander';
import { checkProject, findProjectRoot, getProjectStats, loadConfig, loadProject, ProjectError, sortDiagnostics, unknownRules } from '@changji/core';
import { createPromptPackage, platformNames, PromptError, serializeCharactersLock, serializePromptPackage, serializeShotList } from '@changji/exporters';
import { builtinRules } from '@changji/rules';
import { platforms } from '@changji/types';
import type { Platform, Project, RuleSetting } from '@changji/types';
import { runCheck, showDiagnostics } from './check.js';
import type { CheckOptions } from './check.js';
import { draftProject } from './draft.js';
import { CliError, initProject, writeExports } from './files.js';
import { importScreenplay } from './import.js';
import { doctorDiagnostics, registerProjectCommands } from './project-commands.js';
import { projectReport } from './report.js';
import { reviewProject } from './review.js';
import { watchProject } from './watch.js';

declare const CHANGJI_VERSION: string;
declare const CHANGJI_MINIMUM_NODE: string;
const program = new Command();
const seconds = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });
const inputPath = '项目根目录，省略时从当前目录向上查找';

function localizeUsage(term: string): string {
  return term.replaceAll('[options]', '[选项]').replaceAll('[command]', '[命令]')
    .replaceAll('<format>', '<格式>').replaceAll('<platforms>', '<平台>').replaceAll('<directory>', '<目录>')
    .replaceAll('<id>', '<剧集标识>');
}

program
  .name('changji')
  .description('场记 · 在本地管理剧本、检查连戏并导出镜头提示词。')
  .version(CHANGJI_VERSION, '-V, --version', '显示版本')
  .helpOption('-h, --help', '显示帮助')
  .helpCommand(false)
  .exitOverride()
  .showSuggestionAfterError(false)
  .allowExcessArguments(false)
  .configureOutput({ outputError: () => undefined })
  .configureHelp({
    formatHelp(command, helper) {
      const lines = [`用法：${localizeUsage(helper.commandUsage(command))}`, '', helper.commandDescription(command)];
      const section = <T>(heading: string, items: T[], term: (value: T) => string, description: (value: T) => string) => {
        if (items.length === 0) return;
        lines.push('', heading);
        for (const item of items) {
          const details = description(item);
          lines.push(`  ${localizeUsage(term(item))}${details ? `  ${details}` : ''}`);
        }
      };
      section('参数：', helper.visibleArguments(command), (item) => helper.argumentTerm(item), (item) => helper.argumentDescription(item));
      section('选项：', helper.visibleOptions(command), (item) => helper.optionTerm(item),
        (item) => item.long === '--help' ? '显示帮助' : item.description);
      section('命令：', helper.visibleCommands(command), (item) => helper.subcommandTerm(item), (item) => helper.subcommandDescription(item));
      if (command === program) lines.push('', '运行 changji <命令> --help 查看命令用法。');
      return lines.join('\n') + '\n';
    },
  });

function projectCommand(name: string, description: string, alias?: string): Command {
  const command = program.command(name).description(description).argument('[路径]', inputPath);
  if (alias) command.alias(alias);
  return command;
}

async function rootFor(path: string | undefined): Promise<string> {
  return path === undefined ? (await findProjectRoot()) ?? process.cwd() : resolve(path);
}

async function getProject(path: string | undefined): Promise<Project> {
  return loadProject(await rootFor(path));
}

registerProjectCommands(program, rootFor, getProject);

function selectedPlatforms(input: string | undefined, defaults: Platform[]): Platform[] {
  if (input === undefined) return defaults;
  if (input === 'all') return [...platforms];
  const selected: Platform[] = [];
  for (const token of input.split(',')) {
    const platform = platforms.find((item) => item === token.trim());
    if (!platform) throw new CliError('export.invalid_platform', `平台应为 ${platforms.join('、')} 或 all。`);
    if (!selected.includes(platform)) selected.push(platform);
  }
  return selected;
}

function meetsMinimumVersion(version: string, minimum: string): boolean {
  const parts = version.split('.').map(Number);
  const required = minimum.split('.').map(Number);
  const difference = required.findIndex((part, index) => part !== parts[index]);
  return difference === -1 || (parts[difference] ?? 0) > (required[difference] ?? 0);
}

program.command('init')
  .description('在空目录中初始化项目，默认使用《夜班便利店》模板。')
  .argument('[路径]', '目标目录，省略时使用当前目录')
  .option('--empty', '等同于 --template empty')
  .option('-t, --template <模板>', 'night-shift（夜班便利店）、orbital-repair（轨道维修工）或 empty（空骨架）')
  .action(async (path: string | undefined, options: { empty?: boolean; template?: string }) => {
    if (options.empty && options.template && options.template !== 'empty') {
      throw new CliError('init.conflicting_options', '--empty 不能与示例模板同时使用。');
    }
    const template = options.empty ? 'empty' : options.template ?? 'night-shift';
    const target = await initProject(path ?? '.', template);
    console.log(`已初始化场记项目：${target}`);
    console.log(template === 'empty' ? '编辑 changji.yaml 开始写作。' : '可用 changji check "<项目路径>" 检查示例和练习诊断。');
  });

program.command('import')
  .description('从中文 Markdown、纯文本或简化 Fountain 剧本生成场记项目。')
  .argument('<剧本文件>', '原始剧本路径')
  .argument('[目标目录]', '默认在剧本旁创建 <文件名>-changji')
  .option('--title <标题>', '覆盖推断的项目标题')
  .option('--dry-run', '列出将生成的文件，不写入磁盘')
  .option('--force', '备份并替换现有场记项目（目录自身不能含 .git）')
  .action(importScreenplay);

program.command('draft')
  .description('从一句或一段创意离线生成短剧项目，含分集剧本、资料卡和逐镜分镜。')
  .argument('[路径]', '目标目录，省略时使用当前目录下的 changji-draft')
  .option('--idea <文本>', '创意正文，与 --idea-file 二选一')
  .option('--idea-file <文件>', '从 UTF-8 文件读取创意正文')
  .option('--episodes <集数>', '生成 4 至 12 集，默认为 8 集')
  .option('--genre <类型>', '选择悬疑、都市、科幻、喜剧等语气，省略时从创意推断')
  .option('--title <剧名>', '覆盖推断的剧名')
  .option('--force', '备份并替换现有场记项目（目录自身不能含 .git）')
  .action(draftProject);

projectCommand('check', '检查项目格式、引用和连戏，显示位置及修复建议。', 'validate')
  .option('--strict', '有警告时也返回非零退出码')
  .option('--format <format>', '诊断输出格式，可选 text 或 json，默认 text')
  .action(async (path: string | undefined, options: CheckOptions) => {
    process.exitCode = await runCheck(await rootFor(path), options);
  });

projectCommand('review', '逐条审阅检查结果，可接受安全修复、跳过或持久忽略。')
  .option('--once', '只显示下一条待审阅问题并退出')
  .option('--json', '输出待审阅问题的 JSON 数组')
  .action(async (path: string | undefined, options: { once?: boolean; json?: boolean }) => {
    process.exitCode = await reviewProject(await rootFor(path), options);
  });

projectCommand('watch', '检查项目并监视源文件，保存后自动复查。')
  .option('--once', '只检查一次后退出，退出码与 check 相同')
  .option('--strict', '有警告时也返回退出码 1')
  .action(async (path: string | undefined, { once, strict }: { once?: boolean; strict?: boolean }) => {
    const root = await rootFor(path);
    process.exitCode = once ? await runCheck(root, { strict }) : await watchProject(root, strict === true);
  });

projectCommand('report', '生成包含项目概览、角色、分集时长和诊断摘要的中文 Markdown。')
  .option('-o, --out <文件>', '输出文件，相对项目根目录或使用绝对路径，默认输出到终端')
  .action(async (path: string | undefined, { out }: { out?: string }) => {
    const project = await getProject(path);
    const report = projectReport(project);
    if (out === undefined) process.stdout.write(report);
    else {
      if (!out.trim()) throw new CliError('report.invalid_output', '请为 --out 指定报告文件路径。');
      const file = resolve(project.root, out);
      await writeExports(dirname(file), new Map([[basename(file), report]]));
      console.log(`已生成项目报告：${file}`);
    }
  });

projectCommand('doctor', '检查 Node.js 版本、项目文件布局和数据格式。')
  .option('--strict', '项目结构警告也返回退出码 1')
  .action(async (path: string | undefined, options: { strict?: boolean }) => {
    const version = process.versions.node;
    const requirements = `Node.js ${version}，要求 >=${CHANGJI_MINIMUM_NODE}。`;
    if (meetsMinimumVersion(version, CHANGJI_MINIMUM_NODE)) console.log(`通过 · ${requirements}`);
    else {
      console.log(`[doctor.node_version] ${requirements}请升级 Node.js。`);
      process.exitCode = 1;
    }
    const project = await getProject(path);
    const diagnostics = sortDiagnostics([...unknownRules(project.config, builtinRules), ...doctorDiagnostics(project)]);
    showDiagnostics(diagnostics);
    if (diagnostics.some((issue) => issue.severity === 'error')) process.exitCode = 1;
    else {
      console.log(`项目结构通过：${project.config.title}（${project.root}）`);
      if (options.strict && diagnostics.length) process.exitCode = 1;
    }
  });

projectCommand('export', '导出即梦、可灵、通用等镜头提示词和角色一致性卡。', 'prompt')
  .option('-p, --platform <platforms>', '平台标识用逗号分隔，all 表示全部平台')
  .option('-o, --out <directory>', '输出目录，默认项目下的 exports/')
  .option('-f, --format <format>', '输出 md 或 json，默认 md')
  .option('-e, --episode <id>', '仅导出指定剧集')
  .option('--shot-list', '同时导出分镜 CSV')
  .option('--characters-lock', '同时导出角色一致性卡，无镜头时可单独导出')
  .option('--no-characters-lock', '省略 Markdown 默认附带的角色一致性卡')
  .action(async (path: string | undefined, options: { platform?: string; out?: string; format?: string; episode?: string; shotList?: boolean; charactersLock?: boolean }) => {
    const format = options.format ?? 'md';
    if (format !== 'md' && format !== 'json') throw new CliError('export.invalid_format', '导出格式应为 md 或 json。');
    const project = await getProject(path);
    const episodes = options.episode === undefined
      ? project.episodes : project.episodes.filter((episode) => episode.id === options.episode);
    if (options.episode !== undefined && episodes.length === 0) {
      throw new CliError('export.unknown_episode', `找不到剧集“${options.episode}”。可用 changji episodes 查看剧集标识。`);
    }
    const hasShots = episodes.some((episode) => episode.shots.length > 0);
    if (!hasShots && (!options.charactersLock || options.platform !== undefined || options.shotList)) {
      throw new CliError('export.no_shots', '所选范围没有镜头。添加镜头后再导出。');
    }

    const files = new Map<string, string>();
    const labels: string[] = [];
    const selected = hasShots ? selectedPlatforms(options.platform, project.config.exportPlatforms) : [];
    const suffix = options.episode === undefined ? '' : `-${options.episode}`;
    for (const platform of selected) {
      const file = `prompts-${platform}${suffix}.${format}`;
      files.set(file, serializePromptPackage(createPromptPackage(project, platform, episodes), format));
      labels.push(platformNames[platform]);
    }
    if (options.shotList) {
      files.set(`shots${suffix}.csv`, serializeShotList(episodes));
      labels.push('分镜表');
    }
    if (options.charactersLock ?? (format === 'md')) {
      files.set(`characters-lock${suffix}.${format}`, serializeCharactersLock(project, format, options.episode ? episodes : undefined));
      labels.push('角色锁定卡');
    }
    const output = resolve(project.root, options.out ?? 'exports');
    const paths = await writeExports(output, files);
    paths.forEach((file, index) => console.log(`已导出${labels[index]}：${file}`));
  });

projectCommand('status', '显示项目名称、资料卡、剧集和检查概况。', 'overview')
  .action(async (path: string | undefined) => {
    const project = await getProject(path);
    const stats = getProjectStats(project);
    const issues = checkProject(project, builtinRules);
    console.log(`项目：${project.config.title}\n目录：${project.root}`);
    console.log(`角色 ${stats.characters} · 地点 ${stats.locations} · 道具 ${stats.props} · 剧集 ${stats.episodes} · 镜头 ${stats.shots}`);
    console.log(`检查：${issues.filter((issue) => issue.severity === 'error').length} 个错误，${issues.filter((issue) => issue.severity === 'warn').length} 个警告。`);
  });

projectCommand('characters', '列出角色标识、姓名和别名。', 'cast').action(async (path: string | undefined) => {
  const { characters } = await getProject(path);
  if (characters.size === 0) console.log('项目还没有角色卡。');
  for (const { id, name, aliases, appearanceLock } of characters.values()) {
    console.log(`${id}  ${name}${aliases.length ? `（别名：${aliases.join('、')}）` : ''}  ${Object.keys(appearanceLock).length} 项外观锁定`);
  }
});

projectCommand('episodes', '按集数列出剧集及镜头数。', 'list').action(async (path: string | undefined) => {
  const { episodes } = await getProject(path);
  if (episodes.length === 0) console.log('项目还没有剧集。');
  for (const episode of episodes) {
    const duration = episode.shots.reduce((sum, shot) => sum + shot.duration, 0);
    console.log(`第 ${episode.number} 集  ${episode.id}  ${episode.name}  ${episode.shots.length} 个镜头  ${seconds.format(duration)} 秒`);
  }
});

projectCommand('stats', '统计各集和全项目的镜头数与成片时长。').action(async (path: string | undefined) => {
  const project = await getProject(path);
  const stats = getProjectStats(project);
  for (const episode of project.episodes) {
    const total = episode.shots.reduce((sum, shot) => sum + shot.duration, 0);
    console.log(`${episode.id}  ${episode.shots.length} 个镜头  ${seconds.format(total)} 秒`);
  }
  console.log(`合计：${stats.episodes} 集，${stats.shots} 个镜头，${seconds.format(stats.durationSeconds)} 秒。`);
});

program.command('rules')
  .description('显示内置规则、默认级别及项目开关。')
  .argument('[路径]', '项目目录，找不到项目时显示内置默认设置')
  .action(async (path: string | undefined) => {
    const root = path === undefined ? await findProjectRoot() : resolve(path);
    const config = root === undefined ? undefined : await loadConfig(root);
    for (const rule of builtinRules) {
      const setting: RuleSetting | undefined = config?.rules[rule.code];
      console.log(`${rule.code} [${setting?.enabled === false ? '关闭' : '开启'} · ${setting?.severity ?? rule.severity} · 默认 ${rule.severity}] ${rule.description}`);
      console.log(`  修复建议：${rule.suggestion}`);
    }
    if (config) {
      const diagnostics = unknownRules(config, builtinRules);
      showDiagnostics(diagnostics);
      if (diagnostics.length > 0) process.exitCode = 1;
    }
  });

function commanderMessage(error: CommanderError): string {
  const token = error.message.match(/'([^']+)'/)?.[1];
  const argument = token ? `“${token}”` : '';
  switch (error.code) {
    case 'commander.unknownCommand': return `未知命令${argument}。`;
    case 'commander.unknownOption': return `未知选项${argument}。`;
    case 'commander.optionMissingArgument': return `选项${argument}缺少参数值。`;
    case 'commander.missingMandatoryOptionValue': return `缺少必需选项${argument}。`;
    case 'commander.missingArgument': return `缺少必需参数${argument}。`;
    case 'commander.excessArguments': return '位置参数过多。';
    default: return '命令行参数有误。';
  }
}

try {
  if (process.argv.length === 2) program.help();
  await program.parseAsync();
} catch (error) {
  if (error instanceof CommanderError) {
    process.exitCode = error.exitCode === 0 ? 0 : 2;
    if (error.exitCode !== 0) console.error(`[cli.usage] ${commanderMessage(error)}请查看对应命令的 --help。`);
  } else if (error instanceof ProjectError) {
    showDiagnostics(error.diagnostics);
    process.exitCode = 1;
  } else if (error instanceof CliError || error instanceof PromptError) {
    console.error(`[${error.code}] ${error.message}`);
    process.exitCode = 2;
  } else {
    const system = error instanceof Error && 'code' in error ? String(error.code) : undefined;
    const path = error instanceof Error && 'path' in error ? `（${String(error.path)}）` : '';
    console.error(`[cli.operation_failed] 操作失败${system ? `（${system}）` : ''}${path}。请检查路径和读写权限。`);
    process.exitCode = 2;
  }
}

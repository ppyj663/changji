import type { Command } from 'commander';
import type { Diagnostic, Project } from '@changji/types';
import { CliError } from './files.js';
import { fixProject } from './fix.js';
import { addCard, addCharacter, addEpisode, addGlossary, addShots, positiveInteger, requireEpisode } from './manage.js';
import type { CardOptions, CharacterOptions, EpisodeOptions, ShotOptions } from './manage.js';

const projectOption = '项目根目录，省略时从当前目录向上查找';
const collect = (value: string, previous: string[]): string[] => [...previous, value];

function shotOptions(command: Command): Command {
  return command
    .option('--project <目录>', projectOption)
    .option('--duration <秒>', '镜头时长，默认 5 秒', '5')
    .option('--framing <景别>', '镜头景别，默认中景', '中景')
    .option('--scene <标识>', '场次标识，省略时沿用上一个场次或使用 main')
    .option('--location <标识>', '本集已登记的地点标识')
    .option('--character <标识>', '本集已登记的出镜角色，可重复使用', collect, [])
    .option('--action <动作>', '镜头动作，省略时写入待填占位');
}

export function registerProjectCommands(
  program: Command, rootFor: (path: string | undefined) => Promise<string>, getProject: (path: string | undefined) => Promise<Project>,
): void {
  const add = program.command('add').description('创建资料卡、剧集或镜头，或追加统一用词。').helpCommand(false);
  add.command('character').description('创建角色 YAML 卡，可在终端交互填写。')
    .argument('<角色标识>', '小写英文字母、数字、下划线或短横线')
    .option('--project <目录>', projectOption)
    .option('--name <姓名>', '角色正式姓名')
    .option('--alias <别名>', '角色别名，可重复使用', collect, [])
    .option('--appearance <属性=描述>', '固定外观属性，可重复使用', collect, [])
    .option('--description <简介>', '角色简介')
    .option('--personality <性格>', '角色性格')
    .option('-i, --interactive', '在终端提示填写缺少的字段')
    .action(async (id: string, options: CharacterOptions & { project?: string }) => {
      console.log(`已创建角色卡：${await addCharacter(await rootFor(options.project), id, options)}`);
    });
  for (const [kind, label] of [['prop', '道具'], ['location', '地点']] as const) {
    add.command(kind).description(`创建${label} YAML 卡。`)
      .argument(`<${label}标识>`, '小写英文字母、数字、下划线或短横线')
      .option('--project <目录>', projectOption)
      .requiredOption('--name <名称>', `${label}名称（必填）`)
      .option('--description <简介>', `${label}简介`)
      .action(async (id: string, options: CardOptions & { project?: string }) => {
        console.log(`已创建${label}卡：${await addCard(await rootFor(options.project), kind, id, options)}`);
      });
  }
  add.command('glossary').description('向 glossary/terms.yaml 追加一组统一用词。')
    .argument('<原写法>', '需要替换的写法')
    .argument('<推荐写法>', '项目采用的统一写法')
    .option('--project <目录>', projectOption)
    .action(async (from: string, to: string, options: { project?: string }) => {
      const added = await addGlossary(await rootFor(options.project), from, to);
      console.log(added ? '已追加统一用词至 glossary/terms.yaml。' : '词表已包含这组写法。');
    });
  add.command('episode').description('创建剧集 YAML、剧本 Markdown 和镜头清单。')
    .argument('<剧集标识>', '例如 ep03')
    .option('--project <目录>', projectOption)
    .option('--number <集数>', '指定正整数集数，省略时续编')
    .option('--title <标题>', '剧集标题')
    .option('--from-template <模板>', '使用 empty、night-shift 或 orbital-repair 的剧集模板')
    .action(async (id: string, options: EpisodeOptions & { project?: string }) => {
      console.log(`已创建剧集：${await addEpisode(await rootFor(options.project), id, options)}`);
    });
  shotOptions(add.command('shot').description('在现有镜头布局末尾追加一张可编辑的镜头卡。')
    .argument('<剧集标识>', '已有剧集的标识'))
    .action(async (id: string, options: ShotOptions & { project?: string }) => {
      console.log(`已追加镜头：${(await addShots(await rootFor(options.project), id, 1, options)).join('、')}`);
    });

  const generate = program.command('generate').description('批量生成可编辑的制作骨架。').helpCommand(false);
  shotOptions(generate.command('shots').description('追加一批连续编号的镜头卡。')
    .argument('<剧集标识>', '已有剧集的标识'))
    .requiredOption('--count <数量>', '镜头数量，1 至 100')
    .action(async (id: string, options: ShotOptions & { count: string; project?: string }) => {
      const shots = await addShots(await rootFor(options.project), id, positiveInteger(options.count, '--count', 100), options);
      console.log(`已追加 ${shots.length} 个镜头：${shots.join('、')}`);
    });

  const show = program.command('show').description('查看角色卡或剧集详情。').helpCommand(false);
  show.command('character').description('查看外观锁定、别名、性格和人物关系。')
    .argument('<角色标识>', '已有角色的标识')
    .option('--project <目录>', projectOption)
    .action(async (id: string, options: { project?: string }) => {
      const project = await getProject(options.project);
      const character = project.characters.get(id);
      if (!character) throw new CliError('character.not_found', `找不到角色“${id}”。可用 changji characters 查看标识。`);
      console.log(`${character.name}（${id}） · ${character.source.file}`);
      console.log(`别名：${character.aliases.join('、') || '无'}`);
      if (character.description) console.log(`简介：${character.description}`);
      if (character.personality) console.log(`性格：${character.personality}`);
      for (const [attribute, value] of Object.entries(character.appearanceLock)) console.log(`外观 · ${attribute}：${value}`);
      for (const relation of character.relationships) console.log(`关系 · ${project.characters.get(relation.character)?.name ?? relation.character}：${relation.description}`);
    });
  show.command('episode').description('查看剧集资料、时间轴、剧本路径和镜头清单。')
    .argument('<剧集标识>', '已有剧集的标识')
    .option('--project <目录>', projectOption)
    .action(async (id: string, options: { project?: string }) => {
      const project = await getProject(options.project);
      const episode = requireEpisode(project, id);
      console.log(`第 ${episode.number} 集 · ${episode.name}（${id}） · ${episode.source.file}`);
      if (episode.description) console.log(`梗概：${episode.description}`);
      for (const [field, label] of [['characters', '角色'], ['locations', '地点'], ['props', '道具']] as const) {
        console.log(`${label}：${episode[field].map((key) => project[field].get(key)?.name ?? key).join('、') || '无'}`);
      }
      if (episode.timeline) console.log(`时间轴：${episode.timeline.track} · 故事分钟 ${episode.timeline.start}–${episode.timeline.end}`);
      if (episode.targetDuration !== undefined) console.log(`目标时长：${episode.targetDuration} 秒`);
      console.log(`剧本：${episode.script?.source.file ?? '暂无'}`);
      console.log(`镜头：${episode.shots.length} 个，${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 }).format(episode.shots.reduce((sum, shot) => sum + shot.duration, 0))} 秒`);
      for (const shot of episode.shots) {
        console.log(`  ${shot.id} · ${shot.scene} · ${shot.framing} · ${shot.duration} 秒 · ${shot.action}`);
      }
    });

  program.command('fix').description('预览或应用词表、角色固定外观和同场地点的安全修复。')
    .argument('[路径]', projectOption)
    .option('--dry-run', '只预览文件改动（默认）')
    .option('-y, --yes', '确认应用预览所列的安全修复')
    .action(async (path: string | undefined, { yes, dryRun }: { yes?: boolean; dryRun?: boolean }) => {
      if (yes && dryRun) throw new CliError('fix.conflicting_options', '--yes 和 --dry-run 不能同时使用。');
      await fixProject(await rootFor(path), yes === true);
    });
}

export function doctorDiagnostics(project: Project): Diagnostic[] {
  const issues: Diagnostic[] = [];
  for (const name of ['synopsis.md', 'world.md', 'style.md']) {
    const file = `bible/${name}`;
    const page = project.bible.find((document) => document.source.file === file);
    if (!page?.text.trim()) issues.push({
      code: 'doctor.bible_missing', severity: 'warn', source: { file, line: 1 },
      message: `项目设定 ${file} 缺失或为空。`, suggestion: `在 ${file} 写入设定，也可参考示例项目。`,
    });
  }
  if (!project.episodes.length) issues.push({
    code: 'doctor.no_episodes', severity: 'warn', source: project.config.source,
    message: '项目还没有剧集。', suggestion: '运行 changji add episode ep01 创建第一集。',
  });
  for (const episode of project.episodes) {
    const hasScript = episode.script?.text.replace(/<!--[^]*?-->/gu, '').split(/\r?\n/u)
      .some((line) => line.trim() && !/^\s*#/u.test(line));
    for (const [empty, code, label, suggestion] of [
      [!hasScript, 'doctor.empty_script', '剧本正文为空或缺失', '在剧集目录的 script.md 填写场景、动作和对白。'],
      [!episode.shots.length, 'doctor.no_shots', '没有镜头', `运行 changji add shot ${episode.id} 添加第一张镜头卡。`],
    ] as const) {
      if (empty) issues.push({ code, severity: 'warn', source: episode.source, message: `剧集 ${episode.id} ${label}。`, suggestion });
    }
  }
  return issues;
}

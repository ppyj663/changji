import { readFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { checkProject, DraftError, generateDraft, loadProject, ProjectError } from '@changji/core';
import { builtinRules } from '@changji/rules';
import { diagnosticSummary, showDiagnostics } from './check.js';
import { CliError } from './files.js';
import { deliverProject } from './project-delivery.js';
import { yamlText } from './yaml-files.js';

interface DraftOptions { idea?: string; ideaFile?: string; episodes?: string; genre?: string; title?: string; force?: boolean }

export async function draftProject(path: string | undefined, options: DraftOptions): Promise<void> {
  if ((options.idea === undefined) === (options.ideaFile === undefined)) {
    throw new CliError('draft.idea', '请提供 --idea <文本> 或 --idea-file <文件>，两者选其一。');
  }
  const episodes = options.episodes === undefined ? undefined
    : /^\d+$/u.test(options.episodes) ? Number(options.episodes) : NaN;
  const input = options.ideaFile === undefined ? undefined : await realpath(options.ideaFile);
  let idea = options.idea ?? '';
  if (input !== undefined) {
    const bytes = await readFile(input);
    try {
      idea = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new CliError('draft.idea_encoding', '无法读取创意文本。请把文件另存为 UTF-8。');
    }
  }
  let project;
  try {
    project = generateDraft(idea, { episodes, genre: options.genre, title: options.title });
  } catch (error) {
    if (error instanceof DraftError) throw new CliError(`draft.${error.field}`, error.message);
    throw error;
  }

  const files = new Map<string, string>([
    ['changji.yaml', yamlText({ version: 1, title: project.title })],
    ['.gitignore', 'exports/\n.changji/\n.changji-write/\n'],
    ['glossary/terms.yaml', yamlText({ terms: project.terms })],
  ]);
  for (const [name, content] of Object.entries(project.bible)) files.set(`bible/${name}.md`, content);
  for (const group of ['characters', 'locations', 'props'] as const) {
    for (const card of project[group]) files.set(`${group}/${card.id}.yaml`, yamlText(card));
  }
  let shotCount = 0;
  for (const { script, shots, ...episode } of project.episodes) {
    const folder = `episodes/${episode.id}`;
    files.set(`${folder}/episode.yaml`, yamlText(episode));
    files.set(`${folder}/script.md`, script);
    files.set(`${folder}/shots.yaml`, yamlText({ shots }));
    shotCount += shots.length;
  }

  const target = resolve(path ?? 'changji-draft');
  const backup = await deliverProject(target, files, {
    command: 'draft', input, force: options.force === true,
    async validate(root) {
      const diagnostics = checkProject(await loadProject(root), builtinRules);
      const { error, warn, info } = diagnosticSummary(diagnostics);
      if (error) throw new ProjectError(diagnostics);
      showDiagnostics(diagnostics);
      console.log(`生成校验：${error} 个错误，${warn} 个警告，${info} 条提示。`);
    },
  });
  console.log(`已生成《${project.title}》 · ${project.episodes.length} 集 · ${shotCount} 个镜头 · ${project.characters.length} 个角色`);
  if (backup) console.log(`原项目已备份：${backup}`);
  console.log(`项目目录：${target}\n下一步：changji check "${target}"`);
}

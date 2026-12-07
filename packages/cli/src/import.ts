import { readFile, realpath } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { parseScreenplay, ScreenplayError } from '@changji/core';
import { CliError } from './files.js';
import { deliverProject } from './project-delivery.js';
import { yamlText } from './yaml-files.js';

interface ImportOptions { title?: string; force?: boolean; dryRun?: boolean }

function decodeScript(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
    : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  let source: string | undefined;
  try {
    source = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    if (encoding === 'utf-8' && !(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)) {
      try {
        source = new TextDecoder('gb18030', { fatal: true }).decode(bytes);
      } catch {
        // 统一给出可操作的编码提示。
      }
    }
  }
  if (source === undefined || source.includes('\0')) {
    throw new CliError('import.encoding', '无法读取剧本正文。请把文件另存为 UTF-8 文本。');
  }
  return source;
}

export async function importScreenplay(file: string, path: string | undefined, options: ImportOptions): Promise<void> {
  const suffix = extname(file);
  if (!['.md', '.markdown', '.txt', '.fountain'].includes(suffix.toLowerCase())) {
    throw new CliError('import.file_type', '请选择 .md、.markdown、.txt 或 .fountain 剧本。');
  }
  if (options.title !== undefined && !options.title.trim()) throw new CliError('import.title', '项目标题不能为空。');
  const input = await realpath(file);
  const stem = basename(file, suffix);
  const target = resolve(path ?? join(dirname(resolve(file)), stem + '-changji'));
  const source = decodeScript(await readFile(input));
  let project;
  try {
    project = parseScreenplay(source, stem, options.title);
  } catch (error) {
    if (error instanceof ScreenplayError) throw new CliError('import.invalid_script', error.message);
    throw error;
  }
  const files = new Map<string, string>([
    ['changji.yaml', yamlText({ version: 1, title: project.title })],
    ['.gitignore', 'exports/\n.changji/\n.changji-write/\n'],
    ['glossary/terms.yaml', yamlText({ terms: [] })],
  ]);
  for (const person of project.characters) {
    files.set('characters/' + person.id + '.yaml', yamlText(person));
  }
  for (const location of project.locations) files.set('locations/' + location.id + '.yaml', yamlText(location));
  for (const prop of project.props) files.set('props/' + prop.id + '.yaml', yamlText(prop));
  let count = 0;
  for (const { script, shots, ...episode } of project.episodes) {
    const base = 'episodes/' + episode.id;
    files.set(base + '/episode.yaml', yamlText(episode));
    files.set(base + '/script.md', script);
    files.set(base + '/shots.yaml', yamlText({ shots }));
    count += shots.length;
  }

  const summary = '《' + project.title + '》 · ' + project.episodes.length + ' 集 · ' + count + ' 个镜头 · '
    + project.characters.length + ' 个角色 · ' + project.locations.length + ' 个地点 · ' + project.props.length + ' 个道具';
  if (options.dryRun) {
    console.log('导入预览 · ' + summary + '\n目标目录：' + target);
    for (const name of files.keys()) console.log('  ' + name);
    return;
  }
  const backup = await deliverProject(target, files, { command: 'import', input, force: options.force === true });
  console.log('已导入 · ' + summary);
  if (backup) console.log('原项目已备份：' + backup);
  console.log('项目目录：' + target + '\n下一步：changji check "' + target + '"');
}

import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseScreenplay, ScreenplayError } from '@changji/core';
import { CliError, hasErrorCode } from './files.js';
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

async function entry(path: string) {
  return lstat(path).catch((error: unknown) => {
    if (!hasErrorCode(error, 'ENOENT')) throw error;
  });
}

function includesPath(root: string, file: string): boolean {
  const local = relative(root, file);
  return !isAbsolute(local) && local !== '..' && !local.startsWith('..' + sep);
}

async function deliverProject(target: string, input: string, files: ReadonlyMap<string, string>, force: boolean) {
  await mkdir(dirname(target), { recursive: true });
  const parent = await realpath(dirname(target));
  target = join(parent, basename(target));
  if (includesPath(target, input) || includesPath(target, await realpath(process.cwd()))) {
    throw new CliError('import.unsafe_target', '目标目录不能包含源剧本或当前工作目录。请选择独立目录。');
  }

  const lock = join(parent, '.' + basename(target) + '.changji-import');
  try {
    await mkdir(lock);
  } catch (error) {
    if (hasErrorCode(error, 'EEXIST')) throw new CliError('import.busy', '同一目标正在导入。请在当前导入结束后重试。');
    throw error;
  }

  let stage: string | undefined;
  let displaced: string | undefined;
  let backup: string | undefined;
  let projectLock: string | undefined;
  let published = false;
  try {
    const existing = await entry(target);
    if (existing && !existing.isDirectory()) {
      throw new CliError('import.unsafe_target', '目标必须是普通目录。请换一个目标路径。');
    }
    const contents = existing ? await readdir(target) : [];
    if (contents.length) {
      if (!force) throw new CliError('import.target_not_empty', '目标目录已有文件。请选择空目录，或用 --force 备份并替换已有场记项目。');
      if (contents.includes('.changji-init') || contents.includes('.changji-write')) {
        throw new CliError('import.busy', '目标项目正在写入。请稍后重试。');
      }
      if (contents.some((name) => name.toLowerCase() === '.git') || !(await entry(join(target, 'changji.yaml')))?.isFile()) {
        throw new CliError('import.unsafe_target', '--force 仅可替换带 changji.yaml 且自身不含 .git 的场记项目。');
      }
      const path = join(target, '.changji-write');
      try {
        await mkdir(path);
      } catch (error) {
        if (hasErrorCode(error, 'EEXIST')) throw new CliError('import.busy', '目标项目正在写入。请稍后重试。');
        throw error;
      }
      projectLock = path;
    }

    stage = await mkdtemp(join(parent, '.changji-import-'));
    for (const [file, content] of files) {
      const destination = join(stage, file);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, content, { encoding: 'utf8', flag: 'wx' });
    }
    if (projectLock) {
      backup = await mkdtemp(join(parent, basename(target) + '.backup-'));
      displaced = join(backup, 'project');
      await rename(target, displaced);
      projectLock = join(displaced, '.changji-write');
    } else if (existing) {
      await rmdir(target); // 若其他程序已写入，rmdir 会保留原目录并报错。
    }
    try {
      if (await entry(target)) throw new CliError('import.target_changed', '目标在写入期间出现。请检查目录后重试。');
      await rename(stage, target);
      published = true;
    } catch (error) {
      if (displaced && projectLock) {
        try {
          await rename(displaced, target);
        } catch {
          throw new CliError('import.restore_failed', '新项目未写入。原项目仍完整保存在 ' + displaced + '，可从此处恢复。');
        }
        projectLock = join(target, '.changji-write');
      } else if (existing) {
        await mkdir(target).catch(() => undefined);
      }
      throw error;
    }
    return displaced;
  } finally {
    if (projectLock) await rmdir(projectLock);
    if (stage && !published) await rm(stage, { recursive: true, force: true });
    if (backup && !published && (await readdir(backup)).length === 0) await rmdir(backup);
    await rmdir(lock);
  }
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
  const backup = await deliverProject(target, input, files, options.force === true);
  console.log('已导入 · ' + summary);
  if (backup) console.log('原项目已备份：' + backup);
  console.log('项目目录：' + target + '\n下一步：changji check "' + target + '"');
}

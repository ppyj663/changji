import { lstat, mkdir, mkdtemp, readdir, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { CliError, hasErrorCode } from './files.js';

async function entry(path: string) {
  return lstat(path).catch((error: unknown) => {
    if (!hasErrorCode(error, 'ENOENT')) throw error;
  });
}

function includesPath(root: string, file: string): boolean {
  const local = relative(root, file);
  return !isAbsolute(local) && local !== '..' && !local.startsWith('..' + sep);
}

interface DeliveryOptions {
  command: 'draft' | 'import';
  force: boolean;
  input?: string;
  validate?: (root: string) => Promise<void>;
}

export async function deliverProject(target: string, files: ReadonlyMap<string, string>, options: DeliveryOptions) {
  const issue = (code: string, message: string) => new CliError(options.command + '.' + code, message);
  const cwd = await realpath(process.cwd());
  await mkdir(dirname(target), { recursive: true });
  const parent = await realpath(dirname(target));
  target = join(parent, basename(target));
  const protectedPath = (path: string) => includesPath(path, cwd)
    || (options.input !== undefined && includesPath(path, options.input));
  const protectedMessage = '目标目录不能是文件系统根目录，也不能包含源文件或当前工作目录。请选择独立目录。';
  if (dirname(target) === target || protectedPath(target)) {
    throw issue('unsafe_target', protectedMessage);
  }

  // 沿用 import 的锁名，避免不同版本的 CLI 同时替换同一项目。
  const lock = join(parent, '.' + basename(target) + '.changji-import');
  try {
    await mkdir(lock);
  } catch (error) {
    if (hasErrorCode(error, 'EEXIST')) throw issue('busy', '同一目标正在生成或导入。请在当前操作结束后重试。');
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
      throw issue('unsafe_target', '目标必须是普通目录。请换一个目标路径。');
    }
    if (existing && protectedPath(await realpath(target))) {
      throw issue('unsafe_target', protectedMessage);
    }
    const contents = existing ? await readdir(target) : [];
    if (contents.length) {
      if (!options.force) throw issue('target_not_empty', '目标目录已有文件。请选择空目录，或用 --force 备份并替换已有场记项目。');
      if (contents.includes('.changji-init') || contents.includes('.changji-write')) {
        throw issue('busy', '目标项目正在写入。请稍后重试。');
      }
      if (contents.some((name) => name.toLowerCase() === '.git') || !(await entry(join(target, 'changji.yaml')))?.isFile()) {
        throw issue('unsafe_target', '--force 仅可替换带 changji.yaml 且自身不含 .git 的场记项目。');
      }
      const path = join(target, '.changji-write');
      try {
        await mkdir(path);
      } catch (error) {
        if (hasErrorCode(error, 'EEXIST')) throw issue('busy', '目标项目正在写入。请稍后重试。');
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
    await options.validate?.(stage);
    if (projectLock) {
      backup = await mkdtemp(join(parent, basename(target) + '.backup-'));
      displaced = join(backup, 'project');
      await rename(target, displaced);
      projectLock = join(displaced, '.changji-write');
    } else if (existing) {
      await rmdir(target); // 若其他程序已写入，rmdir 会保留原目录并报错。
    }
    try {
      if (await entry(target)) throw issue('target_changed', '目标在写入期间出现。请检查目录后重试。');
      await rename(stage, target);
      published = true;
    } catch (error) {
      if (displaced && projectLock) {
        try {
          if (await entry(target)) throw error;
          await rename(displaced, target);
        } catch {
          throw issue('restore_failed', '新项目未写入。原项目仍完整保存在 ' + displaced + '，可从此处恢复。');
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

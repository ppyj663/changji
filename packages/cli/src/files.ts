import { constants } from 'node:fs';
import { copyFile, link, lstat, mkdir, mkdtemp, readFile, readdir, rename, rmdir, rm, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export class CliError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

export function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code;
}

export const templateNames = ['empty', 'night-shift', 'orbital-repair'] as const;

export function templateDirectory(name: string): string {
  if (!templateNames.some((template) => template === name)) {
    throw new CliError('template.unknown', `找不到模板“${name}”。可选 ${templateNames.join('、')}。`);
  }
  return fileURLToPath(new URL(`../templates/${name}/`, import.meta.url));
}

export async function initProject(path: string, name: string): Promise<string> {
  const template = templateDirectory(name);
  const target = resolve(path);
  await mkdir(target, { recursive: true });
  const lock = join(target, '.changji-init');
  try {
    await mkdir(lock);
  } catch (error) {
    if (hasErrorCode(error, 'EEXIST')) throw new CliError('init.busy', '目录正在初始化。请等待当前操作结束。');
    throw error;
  }

  const created: Array<{ path: string; directory: boolean }> = [];
  const copy = async (source: string, destination: string, top = false): Promise<void> => {
    for (const entry of await readdir(source, { withFileTypes: true })) {
      if (top && entry.name === 'changji.yaml') continue;
      const from = join(source, entry.name);
      const to = join(destination, top && entry.name === 'gitignore' ? '.gitignore' : entry.name);
      if (entry.isDirectory()) {
        await mkdir(to);
        created.push({ path: to, directory: true });
        await copy(from, to);
      } else if (entry.isFile()) {
        await copyFile(from, to, constants.COPYFILE_EXCL);
        created.push({ path: to, directory: false });
      }
    }
  };

  try {
    const existing = await readdir(target);
    if (existing.some((entry) => entry !== '.git' && entry !== '.changji-init')) {
      throw new CliError('init.target_not_empty', '初始化需要空目录（可以已有 .git）。请选择新目录或空目录。');
    }
    await copy(template, target, true);
    // 配置最后写入，读取方看到配置时，项目文件已就绪。
    await copyFile(join(template, 'changji.yaml'), join(target, 'changji.yaml'), constants.COPYFILE_EXCL);
    return target;
  } catch (error) {
    for (const entry of created.reverse()) {
      await (entry.directory ? rmdir(entry.path) : unlink(entry.path)).catch(() => undefined);
    }
    throw error;
  } finally {
    await rmdir(lock);
  }
}

export async function withProjectLock<T>(root: string, operation: () => Promise<T>): Promise<T> {
  const lock = join(root, '.changji-write');
  try {
    await mkdir(lock);
  } catch (error) {
    if (hasErrorCode(error, 'EEXIST')) throw new CliError('project.write_busy', '项目已有场记写入任务。请等它完成后重试。');
    throw error;
  }
  try {
    return await operation();
  } finally {
    await rmdir(lock);
  }
}

export async function projectPath(root: string, file: string, allowMissing = false): Promise<string> {
  const segments = file.split('/');
  let path = root;
  for (const [index, segment] of segments.entries()) {
    if (!segment || segment === '.' || segment === '..' || /[\\:]/u.test(segment)) {
      throw new CliError('project.unsafe_path', `项目内路径无效：${file}。`);
    }
    path = join(path, segment);
    const info = await lstat(path).catch((error: unknown) => {
      if (allowMissing && hasErrorCode(error, 'ENOENT')) return undefined;
      throw error;
    });
    if (info && (info.isSymbolicLink() || (index < segments.length - 1 && !info.isDirectory()))) {
      throw new CliError('project.unsafe_path', `写入路径包含链接或无效目录：${file}。`);
    }
  }
  return path;
}

export async function safeWrite(path: string, content: string, previous?: string): Promise<void> {
  const staging = await mkdtemp(join(dirname(path), '.changji-write-'));
  const temporary = join(staging, 'data');
  try {
    await writeFile(temporary, content, {
      encoding: 'utf8', mode: previous === undefined ? undefined : (await lstat(path)).mode & 0o777,
    });
    if (previous === undefined) {
      await link(temporary, path);
    } else {
      if (await readFile(path, 'utf8') !== previous) {
        throw new CliError('project.changed_during_write', `文件在操作期间变化：${path}。请重新运行命令。`);
      }
      await rename(temporary, path);
    }
  } finally {
    await unlink(temporary).catch((error: unknown) => { if (!hasErrorCode(error, 'ENOENT')) throw error; });
    await rmdir(staging);
  }
}

export async function writeExports(output: string, files: ReadonlyMap<string, string>): Promise<string[]> {
  await mkdir(output, { recursive: true });
  const staging = await mkdtemp(join(output, '.changji-'));
  const paths: string[] = [];
  try {
    for (const [file, content] of files) await writeFile(join(staging, file), content, 'utf8');
    for (const file of files.keys()) {
      const destination = join(output, file);
      await rename(join(staging, file), destination);
      paths.push(destination);
    }
    return paths;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

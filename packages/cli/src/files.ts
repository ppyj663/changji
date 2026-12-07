import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, rename, rmdir, rm, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export class CliError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

function existsError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EEXIST';
}

export async function initProject(path: string, empty: boolean): Promise<string> {
  const target = resolve(path);
  await mkdir(target, { recursive: true });
  const lock = join(target, '.changji-init');
  try {
    await mkdir(lock);
  } catch (error) {
    if (existsError(error)) throw new CliError('init.busy', '目录正在初始化。请等待当前操作结束。');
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
    const template = fileURLToPath(new URL(`../templates/${empty ? 'empty' : 'night-shift'}/`, import.meta.url));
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

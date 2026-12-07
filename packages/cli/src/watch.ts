import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { isCardSource, isMarkdownSource, isYamlSource, sourceLayout } from '@changji/core';
import { runCheck } from './check.js';
import { hasErrorCode } from './files.js';

// Read the same source layout as the project loader. Polling also catches atomic replacements
// and new episode directories, without recursive watchers on .git or generated files.
async function sourceSnapshot(root: string): Promise<Map<string, string>> {
  const entries = new Map<string, string>();
  const recordError = (path: string, error: unknown) => {
    if (hasErrorCode(error, 'ENOENT')) return;
    entries.set(path, String(error instanceof Error && 'code' in error ? error.code : error));
  };
  const list = async (path: string) => {
    try {
      return (await readdir(join(root, path), { withFileTypes: true })).filter(({ name }) => !name.startsWith('.'));
    } catch (error) {
      recordError(path, error);
      return [];
    }
  };
  const file = async (path: string) => {
    try {
      const { ino, ctimeNs, mtimeNs, size } = await stat(join(root, path), { bigint: true });
      entries.set(path, `${ino}/${ctimeNs}/${mtimeNs}/${size}`);
    } catch (error) {
      recordError(path, error);
    }
  };
  const filesIn = async (path: string, matches: (name: string) => boolean) => {
    const children = await list(path);
    for (const entry of children) {
      if (entry.isFile() && matches(entry.name)) await file(`${path}/${entry.name}`);
    }
  };
  const { config, glossary, cards, bible, episodes } = sourceLayout;
  const { metadata, script, shotList, shotDirectory } = sourceLayout.episode;
  await file(config);
  await file(glossary);
  for (const path of Object.values(cards)) await filesIn(path, isCardSource);
  await filesIn(bible, isMarkdownSource);
  for (const episode of await list(episodes)) {
    if (!episode.isDirectory()) continue;
    const path = `${episodes}/${episode.name}`;
    entries.set(path, 'directory');
    for (const name of [metadata, script, shotList]) await file(`${path}/${name}`);
    await filesIn(`${path}/${shotDirectory}`, isYamlSource);
  }
  return entries;
}

export async function watchProject(root: string, strict: boolean): Promise<number> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  try {
    let previous = await sourceSnapshot(root);
    let status = await runCheck(root, { strict }, true);
    console.log('正在监视项目源文件，按 Ctrl+C 结束。');
    while (!controller.signal.aborted) {
      try {
        await setTimeout(300, undefined, { signal: controller.signal });
      } catch (error) {
        if (hasErrorCode(error, 'ABORT_ERR')) break;
        throw error;
      }
      const next = await sourceSnapshot(root);
      if (controller.signal.aborted) break;
      if (next.size !== previous.size || [...next].some(([path, stamp]) => previous.get(path) !== stamp)) {
        previous = next;
        console.log('项目源文件已变化，重新检查。');
        status = await runCheck(root, { strict });
      }
    }
    return status;
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}

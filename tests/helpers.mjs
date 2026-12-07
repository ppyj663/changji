import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const workspace = fileURLToPath(new URL('../', import.meta.url));
export const fixtureRoot = fileURLToPath(new URL('./fixtures/', import.meta.url));
export const sampleRoot = join(workspace, 'packages', 'cli', 'templates', 'night-shift');

export async function tempDirectory(t) {
  const temp = await mkdtemp(join(tmpdir(), 'changji-test-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  return temp;
}

export async function fixtureProject(t) {
  const root = await tempDirectory(t);
  await cp(join(fixtureRoot, 'project'), root, { recursive: true });
  return root;
}

export async function replace(file, from, to) {
  const source = await readFile(file, 'utf8');
  if (!source.includes(from)) throw new Error(`测试输入缺少 ${from}`);
  await writeFile(file, source.replace(from, to), 'utf8');
}

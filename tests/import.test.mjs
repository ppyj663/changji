import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { cli, workspace } from './helpers.mjs';

test('parseScreenplay 识别中文场次、镜头与简化 Fountain', async () => {
  const { parseScreenplay } = await import(pathToFileURL(join(workspace, 'packages/core/dist/screenplay.js')).href);
  const source = await readFile(join(workspace, 'examples/scripts/凌晨四点十七分.md'), 'utf8');
  const draft = parseScreenplay(source, 'fallback', '试导入');
  assert.equal(draft.title, '试导入');
  assert.ok(draft.episodes.length >= 2);
  assert.ok(draft.characters.length >= 2);
  assert.ok(draft.episodes[0].shots.length >= 2);
  assert.ok(draft.episodes.some((episode) => episode.shots.some((shot) => shot.dialogue || shot.action)));
});

test('import 可 dry-run，并可写入后被 status/check 加载', async () => {
  const target = await mkdtemp(join(tmpdir(), 'changji-import-'));
  try {
    const preview = cli(['import', join(workspace, 'examples/scripts/凌晨四点十七分.md'), target, '--dry-run']);
    assert.match(preview.stdout, /导入预览/);
    const written = cli(['import', join(workspace, 'examples/scripts/凌晨四点十七分.md'), target, '--force']);
    assert.match(written.stdout, /已导入/);
    assert.match(cli(['status', target]).stdout, /剧集|镜头|角色/);
    const checked = cli(['check', target], { status: 1 });
    assert.match(checked.stdout, /检查完成/);
  } finally {
    await rm(target, { recursive: true, force: true });
  }
});

test('import --help 为简体中文', () => {
  const help = cli(['import', '--help']);
  assert.match(help.stdout, /剧本文件/);
  assert.match(help.stdout, /dry-run|预览|列出/);
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { cli, workspace } from './helpers.mjs';

const showcase = join(workspace, 'examples/four-seventeen');

test('门面示例凌晨四点十七分至少十集且镜头充足', () => {
  const stats = cli(['stats', showcase]);
  assert.match(stats.stdout, /合计：10 集，70 个镜头/);
  const total = stats.stdout.match(/合计：10 集，(\d+) 个镜头/);
  assert.ok(total);
  assert.ok(Number(total[1]) >= 60);
});

test('门面示例 check 暴露多种真实连戏问题', () => {
  const result = cli(['check', showcase], { status: 1 });
  const summary = result.stdout.match(/检查完成：(\d+) 个错误，(\d+) 个警告/);
  assert.ok(summary);
  assert.ok(Number(summary[1]) >= 8);
  assert.ok(Number(summary[2]) >= 20);
  for (const code of [
    'character.appearance_drift',
    'character.name_inconsistency',
    'prop.appear_disappear',
    'timeline.conflict',
    'glossary.term_inconsistency',
  ]) {
    assert.match(result.stdout, new RegExp(`\\[${code}\\]`));
  }
});

test('docs/assets 含真实检查输出与截图', async () => {
  const demo = await readFile(join(workspace, 'docs/assets/check-demo.txt'), 'utf8');
  assert.match(demo, /character\.appearance_drift/);
  assert.match(demo, /检查完成：/);
  const png = await readFile(join(workspace, 'docs/assets/check-demo.png'));
  assert.equal(png[0], 0x89);
  assert.equal(png[1], 0x50);
});

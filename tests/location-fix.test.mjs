import assert from 'node:assert/strict';
import { copyFile, cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadProject } from '../packages/core/dist/index.js';
import { cli, fixtureProject, fixtureRoot, replace } from './helpers.mjs';

const fixtures = join(fixtureRoot, 'fix/location');

async function scene(t, fixture) {
  const root = await fixtureProject(t);
  const file = join(root, 'episodes/ep01/shots.yaml');
  await copyFile(join(fixtures, `${fixture}.yaml`), file);
  return { root, file, before: await readFile(file, 'utf8') };
}

test('fix 预览并补齐连续场次中有前后依据的地点，成功后可重跑', async (t) => {
  const { root, file, before } = await scene(t, 'bracketed');
  const preview = cli(['fix', root]).stdout;
  assert.match(preview, /s02\.location "" → "shop"[\s\S]+s03\.location "" → "shop"/u);
  assert.equal(await readFile(file, 'utf8'), before);
  assert.match(cli(['fix', root, '--yes']).stdout, /已更新 1 个文件/u);
  const after = await readFile(file, 'utf8');
  assert.match(after, /# 保留镜头备注[\s\S]+storyboard: A2/u);
  assert.deepEqual((await loadProject(root)).episodes[0].shots.map(({ location }) => location), Array(4).fill('shop'));
  assert.doesNotMatch(cli(['check', root]).stdout, /\[location\.missing\]/u);
  assert.match(cli(['fix', root, '--yes']).stdout, /没有可自动修复/u);
  assert.equal(await readFile(file, 'utf8'), after);
});

for (const fixture of ['conflicting', 'edges', 'scene-break', 'explicit-blank', 'anchored']) {
  test(`fix 跳过不具备安全补齐条件的地点 · ${fixture}`, async (t) => {
    const { root, file, before } = await scene(t, fixture);
    // 让混合地点用例的两个地点都合法，独立检验歧义。
    await writeFile(join(root, 'locations/street.yaml'), 'id: street\nname: 马路\n');
    await replace(join(root, 'episodes/ep01/episode.yaml'), 'locations: [shop]', 'locations: [shop, street]');
    assert.match(cli(['fix', root, '--yes']).stdout, /没有可自动修复/u);
    assert.equal(await readFile(file, 'utf8'), before);
  });
}

test('fix 仅用本集登记的地点卡，并尊重 location.missing 规则开关', async (t) => {
  const { root, file, before } = await scene(t, 'bracketed');
  const episode = join(root, 'episodes/ep01/episode.yaml');
  await replace(episode, 'locations: [shop]', 'locations: []');
  assert.match(cli(['fix', root, '--yes']).stdout, /没有可自动修复/u);
  assert.equal(await readFile(file, 'utf8'), before);
  await replace(episode, 'locations: []', 'locations: [shop]');
  await replace(join(root, 'changji.yaml'), 'rules: {}', 'rules: {location.missing: false}');
  assert.match(cli(['fix', root, '--yes']).stdout, /没有可自动修复/u);
  assert.equal(await readFile(file, 'utf8'), before);
});

test('fix 可以跨独立文件核对前后镜头，仅写入中间文件', async (t) => {
  const root = await fixtureProject(t);
  const directory = join(root, 'episodes/ep01/shots');
  await cp(join(fixtures, 'split'), directory, { recursive: true });
  const names = ['01.yaml', '02.yaml', '03.yml'];
  const before = await Promise.all(names.map((name) => readFile(join(directory, name), 'utf8')));
  const result = cli(['fix', root, '--yes']).stdout;
  assert.match(result, /shots\/02\.yaml:s02\.location/u);
  const after = await Promise.all(names.map((name) => readFile(join(directory, name), 'utf8')));
  assert.equal(after[0], before[0]);
  assert.match(after[1], /# 保留备注[\s\S]+location: shop/u);
  assert.equal(after[2], before[2]);
});

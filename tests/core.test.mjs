import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkProject, findProjectRoot, getProjectStats, loadProject, ProjectError } from '../packages/core/dist/index.js';
import { builtinRules } from '../packages/rules/dist/index.js';
import { fixtureProject, sampleRoot, tempDirectory, replace } from './helpers.mjs';

test('读取 YAML、Markdown 卡及正文，按集数和镜头文件名排序', async () => {
  const project = await loadProject(sampleRoot);
  assert.equal(project.config.title, '夜班便利店');
  assert.equal(project.characters.get('chen-mo').source.file, 'characters/chen-mo.md');
  assert.equal(project.characters.get('chen-mo').source.line, 2);
  assert.equal(project.characters.get('lin-qiao').relationships[0].character, 'tang-yi');
  assert.match(project.episodes[0].script.text, /小票推过来/u);
  assert.deepEqual(project.episodes.map((episode) => episode.id), ['ep01', 'ep02']);
  assert.deepEqual(project.episodes[1].shots.map((shot) => shot.id), ['s01', 's02', 's03', 's04']);
  assert.equal(project.episodes[1].shots[0].source.file, 'episodes/ep02/shots/01.yaml');
  assert.deepEqual(getProjectStats(project), { episodes: 2, characters: 3, locations: 2, props: 3, shots: 8, durationSeconds: 44 });
  assert.equal(await findProjectRoot(join(sampleRoot, 'episodes', 'ep01')), sampleRoot);
});

test('Markdown 前置元数据与正文行号分开处理', async (t) => {
  const root = await fixtureProject(t);
  const project = await loadProject(root);
  assert.equal(project.style.source.line, 4);
  assert.equal(project.style.text.trim(), '灰蓝冷光。');
  assert.equal(project.config.exportPlatforms[0], 'jimeng');
  assert.equal(project.characters.get('lin').appearanceLock.发型, '齐耳黑发');
});

test('错误收集含文件、字段、行号及中文建议', async (t) => {
  const root = await fixtureProject(t);
  await writeFile(join(root, 'episodes/ep01/shots.yaml'),
    'shots:\n  - id: s01\n    duration: -3\n    framing: 中景\n    action: 坐下\n');
  await writeFile(join(root, 'locations/bad.md'), '# 缺少前置元数据');
  await assert.rejects(loadProject(root), (error) => {
    assert.ok(error instanceof ProjectError);
    assert.equal(error.diagnostics.length, 2);
    const [field, frontMatter] = error.diagnostics;
    assert.equal(field.code, 'project.invalid_field');
    assert.equal(field.source.file, 'episodes/ep01/shots.yaml');
    assert.equal(field.source.field, 'shots[0].duration');
    assert.equal(field.source.line, 3);
    assert.equal(frontMatter.code, 'project.missing_front_matter');
    assert.match(frontMatter.suggestion, /顶部/u);
    return true;
  });
});

test('YAML 重复键与空角色外观锁给出模型诊断', async (t) => {
  const root = await fixtureProject(t);
  await writeFile(join(root, 'props/bad.yaml'), 'id: bad\nname: 道具\nname: 副本\n');
  await writeFile(join(root, 'characters/bad.yaml'), 'id: bad\nname: 角色\nappearanceLock: {}\n');
  await assert.rejects(loadProject(root), (error) => {
    assert.ok(error instanceof ProjectError);
    assert.deepEqual(error.diagnostics.map((issue) => issue.code), ['project.invalid_field', 'project.invalid_yaml']);
    assert.equal(error.diagnostics[1].source.line, 3);
    return true;
  });
});

test('重复实体标识和剧集序号被拒绝', async (t) => {
  const root = await fixtureProject(t);
  await writeFile(join(root, 'characters/duplicate.yaml'), 'id: lin\nname: 同名卡\nappearanceLock: {发型: 黑发}\n');
  await mkdir(join(root, 'episodes/ep02'));
  await writeFile(join(root, 'episodes/ep02/episode.yaml'), 'id: ep02\nname: 第二集\nnumber: 1\n');
  await assert.rejects(loadProject(root), (error) => {
    assert.deepEqual(error.diagnostics.map((issue) => [issue.code, issue.source.field]),
      [['project.duplicate', 'id'], ['project.duplicate', 'number']]);
    return true;
  });
});

test('同一集不能同时维护清单和独立镜头文件', async (t) => {
  const root = await fixtureProject(t);
  await writeFile(join(root, 'episodes/ep01/shots.yaml'), 'shots: []\n');
  await mkdir(join(root, 'episodes/ep01/shots'));
  await writeFile(join(root, 'episodes/ep01/shots/01.yaml'), 'id: s01\n');
  await assert.rejects(loadProject(root), (error) => error.diagnostics[0].code === 'episode.shot_sources_conflict');
});

test('项目缺失及规则配置拼写错误带有码', async (t) => {
  const temp = await tempDirectory(t);
  await assert.rejects(loadProject(temp), (error) => error.diagnostics[0].code === 'project.not_found');
  const root = await fixtureProject(t);
  await replace(join(root, 'changji.yaml'), 'rules: {}', 'rules:\n  character.misspelled: false');
  const diagnostics = checkProject(await loadProject(root), builtinRules);
  assert.ok(diagnostics.some((issue) => issue.code === 'project.unknown_rule' && /character.misspelled/.test(issue.source.field)));
});

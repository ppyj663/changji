import assert from 'node:assert/strict';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkProject, loadProject } from '../packages/core/dist/index.js';
import { builtinRules } from '../packages/rules/dist/index.js';
import { fixtureProject, fixtureRoot, replace, sampleRoot } from './helpers.mjs';

for (const rule of builtinRules) {
  for (const variant of ['pass', 'fail']) {
    test(`${rule.code} · ${variant}`, async (t) => {
      const root = await fixtureProject(t);
      await copyFile(join(fixtureRoot, 'rules', rule.code, variant + '.yaml'), join(root, 'episodes/ep01/shots.yaml'));
      const diagnostics = checkProject(await loadProject(root), [rule]);
      if (variant === 'pass') {
        assert.deepEqual(diagnostics, []);
      } else {
        assert.ok(diagnostics.length >= 2);
        if (rule.code === 'location.missing') {
          assert.deepEqual(diagnostics.map((issue) => issue.source.field), ['shots[0].location', 'shots[2].location']);
        }
        for (const issue of diagnostics) {
          assert.equal(issue.code, rule.code);
          assert.equal(issue.severity, rule.severity);
          assert.match(issue.source.file, /episodes\/ep01\/(shots|episode)\.yaml/u);
          assert.ok(issue.source.line >= 1);
          assert.ok(issue.source.field);
          assert.match(issue.suggestion, /\p{Script=Han}/u);
        }
      }
    });
  }
}

test('示例恰有两处练习问题，并支持规则关闭和降级', async () => {
  const project = await loadProject(sampleRoot);
  const diagnoses = checkProject(project, builtinRules);
  assert.deepEqual(diagnoses.map((issue) => [issue.code, issue.severity]), [
    ['character.appearance_drift', 'error'], ['glossary.term_inconsistency', 'warn'],
  ]);
  assert.equal(diagnoses[1].source.line, 5);
  assert.equal(diagnoses[1].source.column, 1);
  project.config.rules['character.appearance_drift'] = { enabled: false };
  project.config.rules['glossary.term_inconsistency'] = { enabled: true, severity: 'info' };
  assert.deepEqual(checkProject(project, builtinRules).map((issue) => issue.severity), ['info']);
});

test('同轨剧集倒序会提示，独立轨道允许时间重叠', async (t) => {
  const root = await fixtureProject(t);
  const file = join(root, 'episodes/ep02/episode.yaml');
  await mkdir(join(root, 'episodes/ep02'));
  await writeFile(file, 'id: ep02\nnumber: 2\nname: 倒叙片段\ntimeline: {start: 4, end: 6}\n');
  const rule = builtinRules.filter((item) => item.code === 'timeline.conflict');
  assert.equal(checkProject(await loadProject(root), rule).length, 1);
  await replace(file, 'start: 4', 'track: flashback, start: 4');
  assert.deepEqual(checkProject(await loadProject(root), rule), []);
});

test('角色离开画面后，在同一场次仍继承已有服装和妆容', async (t) => {
  const root = await fixtureProject(t);
  await writeFile(join(root, 'episodes/ep01/shots.yaml'), [
    'shots:',
    '  - {id: s01, duration: 4, framing: 中景, action: 开门, characters: [{id: lin, clothing: 米色衬衫}]}',
    '  - {id: s02, duration: 4, framing: 中景, action: 关门, characters: [{id: chen}]}',
    '  - {id: s03, duration: 4, framing: 中景, action: 开灯, characters: [{id: lin, clothing: 蓝色工装}]}',
    '  - {id: s04, duration: 4, scene: next, framing: 中景, action: 下班, characters: [{id: lin, clothing: 黑色外套}]}',
  ].join('\n'));
  const rule = builtinRules.filter((item) => item.code === 'continuity.clothing');
  assert.deepEqual(checkProject(await loadProject(root), rule).map((issue) => issue.source.field), ['shots[2].characters[0].clothing']);
});

test('镜头引用已建卡但未列入剧集的道具时指向当前字段', async (t) => {
  const root = await fixtureProject(t);
  await replace(join(root, 'episodes/ep01/episode.yaml'), '[key, ticket]', '[ticket]');
  await writeFile(join(root, 'episodes/ep01/shots.yaml'),
    'shots: [{id: s01, duration: 4, framing: 中景, action: 转身, props: [key]}]\n');
  const rule = builtinRules.filter((item) => item.code === 'episode.missing_refs');
  const [issue] = checkProject(await loadProject(root), rule);
  assert.equal(issue.source.field, 'shots[0].props[0]');
  assert.match(issue.message, /尚未列入/u);
});

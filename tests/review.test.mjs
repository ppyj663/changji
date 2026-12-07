import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { binary, cli, fixtureProject, replace, tempDirectory } from './helpers.mjs';

function tty(root, input) {
  const mock = ['stdin', 'stdout'].map((stream) => `process.${stream}.isTTY = true`).join('\n');
  const result = spawnSync(process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(mock)}`, binary, 'review', root],
    { input, encoding: 'utf8', timeout: 8000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('review 复用 check 的顺序，提供上下文与修复，非 TTY 列表和 --once 都无需输入', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root]);
  const diagnostics = JSON.parse(cli(['check', root, '--format', 'json'], { status: 1 }).stdout).diagnostics;
  const list = JSON.parse(cli(['review', root, '--json']).stdout);
  assert.deepEqual(list.map(({ id, context, fixes, ...issue }) => issue), diagnostics);
  assert.equal(list[0].context.shot.id, 's03');
  assert.ok(list[0].context.characters.some(({ name }) => name === '林乔'));
  assert.equal(list[0].fixes[0].after, '齐耳黑色直发');
  assert.match(list[1].context.excerpt, /热柜/u);
  const once = cli(['review', root, '--once']).stdout;
  assert.match(once, /character.appearance_drift[\s\S]*修复建议[\s\S]*镜头：[\s\S]*角色：/u);
  assert.doesNotMatch(once, /glossary.term_inconsistency|\[q\]/u);
  assert.match(cli(['review', root]).stdout, /glossary.term_inconsistency/u);
  await assert.rejects(readFile(join(root, '.changji/review-state.json')), { code: 'ENOENT' });
  assert.match(cli(['review', root, '--json', '--once'], { status: 2 }).stderr, /\[review.conflicting_options\]/u);
});

test('TTY 接受当前问题、跳过仅本轮、忽略跨进程，check 仍报告该项', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root]);
  const script = join(root, 'episodes/ep02/script.md');
  const before = await readFile(script, 'utf8');
  assert.match(tty(root, 'a\ns\n'), /已应用安全修复[\s\S]*本轮审阅结束/u);
  assert.equal(await readFile(script, 'utf8'), before);
  const [remaining] = JSON.parse(cli(['review', root, '--json']).stdout);
  assert.equal(remaining.code, 'glossary.term_inconsistency');
  assert.match(tty(root, 'i\n'), /已保存忽略状态/u);
  const state = JSON.parse(await readFile(join(root, '.changji/review-state.json'), 'utf8'));
  assert.deepEqual(state, { version: 1, ignored: [remaining.id] });
  assert.deepEqual(JSON.parse(cli(['review', root, '--json']).stdout), []);
  assert.match(cli(['check', root]).stdout, /glossary.term_inconsistency/u);
  await writeFile(script, before.replace('热柜', '热柜热柜'));
  assert.equal(JSON.parse(cli(['review', root, '--json']).stdout).length, 2);
});

test('TTY 接受同一行第一个词表诊断，只替换当前出现位置，EOF 安全退出', async (t) => {
  const root = await fixtureProject(t);
  await replace(join(root, 'changji.yaml'), 'rules: {}', 'rules: {bible.stub: false}');
  await writeFile(join(root, 'bible/style.md'), '热柜旁还有一台热柜。\n');
  assert.match(tty(root, 'a\n'), /已应用安全修复/u);
  assert.equal(await readFile(join(root, 'bible/style.md'), 'utf8'), '热饮柜旁还有一台热柜。\n');
});

test('TTY 接受 YAML 中的一个词条时保留同一标量中的其他诊断', async (t) => {
  const root = await fixtureProject(t);
  await replace(join(root, 'changji.yaml'), 'rules: {}', 'rules: {bible.stub: false}');
  const shots = join(root, 'episodes/ep01/shots.yaml');
  await writeFile(shots, 'shots: [{id: s01, duration: 8, framing: 中景, location: shop, action: 热柜响了，热柜与旧字号}]\n');
  await writeFile(join(root, 'glossary/terms.yaml'),
    'terms: [{preferred: 热饮柜, variants: [热柜]}, {preferred: 新字号, variants: [旧字号]}]\n');
  const [first] = JSON.parse(cli(['review', root, '--json']).stdout);
  assert.equal(first.code, 'glossary.term_inconsistency', first.message);
  assert.equal(first.fixes.length, first.message.includes('热柜') ? 2 : 1);
  assert.match(tty(root, 'a\nq\n'), /已应用安全修复/u);
  const output = await readFile(shots, 'utf8');
  assert.match(output, first.message.includes('热柜') ? /热饮柜响了，热饮柜与旧字号/u : /热柜响了，热柜与新字号/u);
});

test('review --json 可报告项目结构错误并区分损坏的本地状态', async (t) => {
  const root = await tempDirectory(t);
  assert.equal(JSON.parse(cli(['review', root, '--json'], { status: 1 }).stdout)[0].code, 'project.not_found');
  cli(['init', root, '--empty']);
  tty(root, 'i\nq\n');
  await writeFile(join(root, '.changji/review-state.json'), '{}\n');
  assert.match(cli(['review', root, '--json'], { status: 2 }).stderr, /\[review.invalid_state\]/u);
});

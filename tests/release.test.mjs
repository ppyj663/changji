import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { cli, fixtureProject, tempDirectory, workspace } from './helpers.mjs';

async function listFiles(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => relative(directory, join(entry.parentPath, entry.name)));
}

for (const slug of ['night-shift', 'orbital-repair']) {
  test(`${slug} 示例和模板双向同步`, async () => {
    const example = join(workspace, 'examples', slug);
    const template = join(workspace, 'packages/cli/templates', slug);
    const files = await listFiles(template);
    const exampleFile = (file) => file === 'gitignore' ? '.gitignore' : file;
    const tracked = (await listFiles(example)).filter((file) => file !== 'README.md' && !/^exports[\\/]/u.test(file));
    assert.deepEqual(tracked.sort(), files.map(exampleFile).sort());
    for (const file of files) assert.deepEqual(await readFile(join(template, file)), await readFile(join(example, exampleFile(file))));
  });
}

test('第二示例可初始化，诊断按源位置稳定输出，严格模式返回 1', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root, '--template', 'orbital-repair']);
  const args = ['check', root, '--format', 'json'];
  const { stdout } = cli(args);
  assert.equal(cli([...args, '--strict'], { status: 1 }).stdout, stdout);
  const { diagnostics, summary } = JSON.parse(stdout);
  assert.deepEqual(summary, { error: 0, warn: 2, info: 0 });
  assert.deepEqual(diagnostics.map(({ code, source }) => [code, source.file, source.line]), [
    ['glossary.term_inconsistency', 'episodes/ep01/script.md', 11],
    ['dialogue.orphan_speaker', 'episodes/ep02/shots/04.yaml', 11],
  ]);
  for (const issue of diagnostics) {
    assert.match(issue.message, /\p{Script=Han}/u);
    assert.match(issue.suggestion, /\p{Script=Han}/u);
  }
  assert.match(cli(['stats', root]).stdout, /2 集，8 个镜头，45 秒/u);
  cli(['doctor', root, '--strict']);
});

test('init 拒绝未知模板和冲突参数，并保留目标目录', async (t) => {
  const root = await tempDirectory(t);
  assert.match(cli(['init', root, '--template', '../empty'], { status: 2 }).stderr, /template.unknown/u);
  assert.match(cli(['init', root, '--empty', '--template', 'orbital-repair'], { status: 2 }).stderr, /init.conflicting_options/u);
  assert.deepEqual(await readdir(root), []);
});

test('doctor 区分缺少设定、空剧本、无镜头和重复角色标识', async (t) => {
  const root = await fixtureProject(t);
  cli(['add', 'episode', 'ep02', '--project', root]);
  const result = cli(['doctor', root]).stdout;
  for (const code of ['doctor.bible_missing', 'doctor.empty_script', 'doctor.no_shots']) assert.ok(result.includes(`[${code}]`));
  assert.match(cli(['doctor', root, '--strict'], { status: 1 }).stdout, /doctor.no_shots/u);
  await writeFile(join(root, 'characters/duplicate.yaml'), 'id: chen\nname: 重复\nappearanceLock: {发型: 卷发}\n');
  assert.match(cli(['doctor', root], { status: 1 }).stdout, /project.duplicate/u);
});

test('check 的 0、1、2 退出码适用于干净项目、结构错误和用法错误', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root, '--empty']);
  const { diagnostics, summary } = JSON.parse(cli(['check', root, '--format', 'json', '--strict']).stdout);
  assert.deepEqual(summary, { error: 0, warn: 0, info: 3 });
  assert.ok(diagnostics.every(({ code }) => code === 'bible.stub'));
  await writeFile(join(root, 'changji.yaml'), 'version: [\n');
  assert.equal(JSON.parse(cli(['check', root, '--format', 'json'], { status: 1 }).stdout).diagnostics[0].code, 'project.invalid_yaml');
  const invalid = cli(['check', root, '--format', 'yaml'], { status: 2 });
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /check.invalid_format/u);
});

test('五种模板的 JSON、分镜和角色锁定卡重跑结果逐字节一致', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root, '--template', 'orbital-repair']);
  const args = ['export', root, '--platform', 'all', '--episode', 'ep02', '--format', 'json', '--shot-list', '--characters-lock'];
  cli(args);
  const output = join(root, 'exports');
  const files = (await readdir(output)).sort();
  assert.equal(files.length, 7);
  const before = await Promise.all(files.map((file) => readFile(join(output, file))));
  cli(args);
  assert.deepEqual(await Promise.all(files.map((file) => readFile(join(output, file)))), before);
  for (const [platform, label] of [['jimeng', '视角'], ['kling', '摄影机位置'], ['generic', '机位'], ['xiaoyunque', '镜头方位'], ['doubao', '取景角度']]) {
    const pack = JSON.parse(await readFile(join(output, `prompts-${platform}-ep02.json`), 'utf8'));
    assert.equal(pack.schemaVersion, 1);
    assert.equal(pack.version, 1);
    const [shot] = pack.episodes[0].shots;
    assert.deepEqual([shot.scene, shot.locationId, shot.characterIds, shot.propIds, shot.storyTime, shot.cameraAngle],
      ['receive', 'outer-ring', ['xu-yao'], ['test-meter', 'relay-tab'], { start: 5, end: 6 }, '轴线左侧']);
    assert.ok(shot.prompt.includes(`${label}：轴线左侧`));
  }
  const csv = await readFile(join(output, 'shots-ep02.csv'), 'utf8');
  assert.match(csv, /"机位","接续说明","故事开始（分钟）","故事结束（分钟）","服装与妆容","道具进出","源文件"/u);
  assert.match(csv, /"轴线左侧","",6,7,"xu-yao：服装 墨白舱外服","bridge-clip 出现：/u);
  const lock = JSON.parse(await readFile(join(output, 'characters-lock-ep02.json'), 'utf8'));
  assert.equal(lock.schemaVersion, 1);
  assert.deepEqual(lock.characters.map(({ id }) => id), ['he-yang', 'xu-yao', 'zou-ning']);
  assert.ok(lock.characters.find(({ id }) => id === 'xu-yao').wardrobe[0].looks.some(({ clothing }) => clothing === '墨白舱外服'));
});

test('角色锁定卡可在第一张镜头创建前单独导出', async (t) => {
  const root = await fixtureProject(t);
  cli(['export', root, '--characters-lock']);
  assert.deepEqual(await readdir(join(root, 'exports')), ['characters-lock.md']);
  assert.match(await readFile(join(root, 'exports/characters-lock.md'), 'utf8'), /林乔[\s\S]*发型：齐耳黑发/u);
});

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadProject } from '../packages/core/dist/index.js';
import { binary, cli, fixtureProject, tempDirectory } from './helpers.mjs';

const role = ['add', 'character', 'su-he', '--name', '苏禾', '--alias', '小禾', '--alias', '苏师傅',
  '--appearance', '发型=短卷发', '--appearance', '标记=肩章=白色', '--description', '维护员', '--personality', '寡言'];

test('add character 写出可加载的角色资料，show 与 list 展示锁定属性', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root, '--empty']);
  cli([...role, '--project', root]);
  const { characters } = await loadProject(root);
  assert.deepEqual(characters.get('su-he').appearanceLock, { 发型: '短卷发', 标记: '肩章=白色' });
  assert.deepEqual(characters.get('su-he').aliases, ['小禾', '苏师傅']);
  assert.match(cli(['show', 'character', 'su-he', '--project', root]).stdout, /寡言[\s\S]*肩章=白色/u);
  assert.match(cli(['cast', root]).stdout, /2 项外观锁定/u);
  assert.match(cli(['show', 'character', 'missing', '--project', root], { status: 2 }).stderr, /character.not_found/u);
});

test('角色标识、别名和外观输入有明确错误，既有 Markdown 卡保持原样', async (t) => {
  const root = await fixtureProject(t);
  const before = await readFile(join(root, 'characters/lin.md'));
  for (const [command, code] of [
    [['add', 'character', '../lin'], 'add.invalid_id'],
    [['add', 'character', 'nul'], 'add.invalid_id'],
    [['add', 'character', 'spare'], 'add.character_details_required'],
    [['add', 'character', 'spare', '--interactive'], 'add.terminal_required'],
    [['add', 'character', 'spare', '--name', '甲', '--appearance', '缺值'], 'add.invalid_appearance'],
    [['add', 'character', 'spare', '--name', '甲', '--appearance', '发型=长发', '--appearance', '发型=短发'], 'add.duplicate_appearance'],
    [['add', 'character', 'spare', '--name', '甲', '--appearance', '发型=长发', '--alias', '甲'], 'add.duplicate_alias'],
    [['add', 'character', 'lin', '--name', '甲', '--appearance', '发型=长发'], 'add.character_exists'],
  ]) {
    assert.ok(cli([...command, '--project', root], { status: 2 }).stderr.includes(`[${code}]`));
  }
  assert.deepEqual(await readFile(join(root, 'characters/lin.md')), before);
  assert.deepEqual((await readdir(join(root, 'characters'))).sort(), ['chen.yaml', 'lin.md']);
});

test('并发创建同一角色只成功一次，写入锁释放后可继续操作', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root, '--empty']);
  const run = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [binary, ...role, '--project', root], { stdio: 'ignore' });
    child.on('error', reject);
    child.on('close', resolve);
  });
  assert.deepEqual((await Promise.all([run(), run()])).sort(), [0, 2]);
  cli(['add', 'episode', 'ep01', '--project', root]);
  assert.equal((await loadProject(root)).characters.size, 1);
});

test('项目管理命令拒绝通过链接写入外部目录', async (t) => {
  const root = await fixtureProject(t);
  const external = await tempDirectory(t);
  await symlink(external, join(root, 'episodes/ep01/shots'), 'junction');
  await symlink(external, join(root, 'characters/su-he.yaml'), 'junction');
  const { stderr } = cli([...role, '--project', root], { status: 2 });
  assert.match(stderr, /project.unsafe_path/u);
  assert.deepEqual(await readdir(external), []);
});

test('add episode 写入三份骨架，续编集数且拒绝重复集数', async (t) => {
  const root = await fixtureProject(t);
  cli(['add', 'episode', 'ep03', '--number', '3', '--title', '清晨', '--project', root]);
  cli(['add', 'episode', 'ep04'], { cwd: join(root, 'episodes/ep03') });
  assert.deepEqual((await readdir(join(root, 'episodes/ep03'))).sort(), ['episode.yaml', 'script.md', 'shots.yaml']);
  assert.match(await readFile(join(root, 'episodes/ep03/script.md'), 'utf8'), /第 3 集 · 清晨/u);
  assert.match(cli(['show', 'episode', 'ep04', '--project', root]).stdout, /第 4 集.*0 个，0 秒/su);
  assert.match(cli(['episodes', root]).stdout, /ep04.*0 秒/u);
  assert.match(cli(['add', 'episode', 'ep05', '--number', '3', '--project', root], { status: 2 }).stderr, /add.episode_number_exists/u);
  assert.match(cli(['add', 'episode', 'ep05', '--number', '1.2', '--project', root], { status: 2 }).stderr, /add.invalid_number/u);
  assert.match(cli(['add', 'episode', 'ep03', '--project', root], { status: 2 }).stderr, /add.episode_exists/u);
  assert.match(cli(['show', 'episode', 'missing', '--project', root], { status: 2 }).stderr, /episode.not_found/u);
});

test('剧集模板复制第一集的制作材料，更新编号和标题', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root, '--template', 'orbital-repair']);
  cli(['add', 'episode', 'draft', '--from-template', 'orbital-repair', '--title', '替换标题', '--project', root]);
  const episode = (await loadProject(root)).episodes.at(-1);
  assert.equal(episode.number, 3);
  assert.equal(episode.id, 'draft');
  assert.equal(episode.shots.length, 4);
  assert.match(episode.script.text, /^# 第 3 集 · 替换标题/mu);
  assert.match(episode.script.text, /继电片/u);
});

test('追加汇总镜头保留注释、类型、行尾和未建模字段', async (t) => {
  const root = await fixtureProject(t);
  const file = join(root, 'episodes/ep01/shots.yaml');
  await writeFile(file, '\uFEFF# 镜头组\r\nshots:\r\n  - id: s09\r\n    duration: 4 # 秒\r\n    framing: 近景\r\n    location: shop\r\n    action: 开门\r\n    storyboard: "图 1"\r\n');
  cli(['add', 'shot', 'ep01', '--duration', '2.5', '--framing', '全景', '--character', 'lin', '--project', root]);
  cli(['generate', 'shots', 'ep01', '--count', '2', '--project', root]);
  const raw = await readFile(file, 'utf8');
  assert.match(raw, /^\uFEFF# 镜头组\r\n/u);
  assert.match(raw, /4 # 秒\r\n/u);
  assert.match(raw, /storyboard: "图 1"\r\n/u);
  assert.doesNotMatch(raw, /(?<!\r)\n/u);
  const shots = (await loadProject(root)).episodes[0].shots;
  assert.deepEqual(shots.map(({ id }) => id), ['s09', 's10', 's11', 's12']);
  assert.equal(shots[1].duration, 2.5);
  assert.equal(shots[1].location, 'shop');
  assert.equal(shots[1].characters[0].id, 'lin');
  assert.deepEqual(shots[2].characters, []);
});

test('连续追加独立镜头时保持排序且不生成汇总文件', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root]);
  const directory = join(root, 'episodes/ep02');
  const original = await readFile(join(directory, 'shots/04.yaml'));
  cli(['generate', 'shots', 'ep02', '--count', '2'], { cwd: directory });
  cli(['add', 'shot', 'ep02', '--character', 'chen-mo'], { cwd: directory });
  assert.ok(!(await readdir(directory)).includes('shots.yaml'));
  assert.deepEqual(await readFile(join(directory, 'shots/04.yaml')), original);
  const shots = (await loadProject(root)).episodes[1].shots;
  assert.deepEqual(shots.slice(4).map(({ id, scene, location }) => [id, scene, location]), [
    ['s05', 'awning', 'awning'], ['s06', 'awning', 'awning'], ['s07', 'awning', 'awning'],
  ]);
});

test('无效镜头参数、别名清单和占用的写入锁保持原文件', async (t) => {
  const root = await fixtureProject(t);
  const file = join(root, 'episodes/ep01/shots.yaml');
  const original = 'other: &shots []\nshots: *shots\n';
  await writeFile(file, original);
  for (const [command, code] of [
    [['add', 'shot', 'ep01', '--duration', '-1'], 'add.invalid_duration'],
    [['add', 'shot', 'ep01', '--location', 'ghost'], 'add.location_not_declared'],
    [['add', 'shot', 'ep01', '--character', 'ghost'], 'add.character_not_declared'],
    [['add', 'shot', 'ep01'], 'add.shots_not_editable'],
    [['generate', 'shots', 'ep01', '--count', '101'], 'add.invalid_number'],
  ]) {
    assert.ok(cli([...command, '--project', root], { status: 2 }).stderr.includes(`[${code}]`));
  }
  await mkdir(join(root, '.changji-write'));
  assert.match(cli(['add', 'shot', 'ep01', '--project', root], { status: 2 }).stderr, /project.write_busy/u);
  assert.equal(await readFile(file, 'utf8'), original);
});

test('项目管理入口和全部子命令提供中文帮助', () => {
  for (const command of [['add'], ['add', 'character'], ['add', 'episode'], ['add', 'shot'],
    ['show'], ['show', 'character'], ['show', 'episode'], ['generate'], ['generate', 'shots'], ['fix']]) {
    const { stdout } = cli([...command, '--help']);
    assert.match(stdout, /^用法：changji/u);
    assert.match(stdout, /显示帮助/u);
    assert.doesNotMatch(stdout, /default:|display help|Usage:|\[options\]|\[command\]/u);
  }
});

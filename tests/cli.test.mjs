import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fixtureProject, replace, sampleRoot, tempDirectory, workspace } from './helpers.mjs';

const binary = join(workspace, 'packages', 'cli', 'bin', 'changji.js');
function cli(args, { cwd = workspace, status = 0, nodeArgs = [] } = {}) {
  const result = spawnSync(process.execPath, [...nodeArgs, binary, ...args], { cwd, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, status, `${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  return result;
}

test('仓库里的夜班便利店示例与初始化模板同步', async () => {
  const example = join(workspace, 'examples', 'night-shift');
  const entries = await readdir(sampleRoot, { recursive: true, withFileTypes: true });
  for (const entry of entries.filter((item) => item.isFile())) {
    const original = join(entry.parentPath, entry.name);
    const path = relative(sampleRoot, original);
    assert.deepEqual(await readFile(join(example, path === 'gitignore' ? '.gitignore' : path)), await readFile(original), path);
  }
});

test('CLI 初始化示例、诊断、角色、统计和四平台导出', async (t) => {
  const temp = await tempDirectory(t);
  const target = join(temp, '我的 短剧');
  assert.match(cli(['init', target]).stdout, /已初始化场记项目/u);
  assert.match(await readFile(join(target, '.gitignore'), 'utf8'), /exports\//);
  const output = cli(['check', target, '--format', 'json'], { status: 1 }).stdout;
  const { summary, diagnostics } = JSON.parse(output);
  assert.deepEqual(summary, { error: 1, warn: 1, info: 0 });
  assert.equal(diagnostics[0].code, 'character.appearance_drift');
  assert.match(cli(['overview', target]).stdout, /夜班便利店/u);
  assert.match(cli(['cast', target]).stdout, /小乔/u);
  assert.match(cli(['list', target]).stdout, /第 2 集.*留个位置/u);
  assert.match(cli(['stats'], { cwd: join(target, 'episodes', 'ep01') }).stdout, /8 个镜头，44 秒/u);
  assert.match(cli(['rules', target]).stdout, /appearance_drift \[开启 · error/u);

  assert.match(cli(['export', target]).stdout, /已导出小云雀/u);
  assert.deepEqual((await readdir(join(target, 'exports'))).sort(), [
    'prompts-doubao.md', 'prompts-jimeng.md', 'prompts-kling.md', 'prompts-xiaoyunque.md',
  ]);
  const packPath = join(target, '自选输出/prompts-kling-ep02.json');
  cli(['prompt', target, '--platform', 'kling', '--episode', 'ep02', '--format', 'json', '--out', '自选输出']);
  const pack = JSON.parse(await readFile(packPath, 'utf8'));
  assert.equal(pack.platform, 'kling');
  assert.deepEqual(pack.episodes.map((episode) => episode.id), ['ep02']);
  assert.match(pack.episodes[0].shots[0].prompt, /发型=灰黑发盘成低髻/u);

  await replace(join(target, 'episodes/ep01/shots.yaml'), '齐肩卷发', '齐耳黑色直发');
  assert.match(cli(['validate', target]).stdout, /0 个错误，1 个警告/u);
  cli(['validate', target, '--strict'], { status: 1 });
  await replace(join(target, 'episodes/ep02/script.md'), '热柜', '热饮柜');
  assert.match(cli(['validate', target, '--strict']).stdout, /0 个错误，0 个警告/u);
});

test('空项目支持当前已有的 Git 目录，重复初始化保留原有文件', async (t) => {
  const target = await tempDirectory(t);
  await mkdir(join(target, '.git'));
  cli(['init', '--empty'], { cwd: target });
  assert.match(cli(['check', target]).stdout, /0 个错误/u);
  assert.match(cli(['cast', target]).stdout, /还没有角色卡/u);
  assert.match(cli(['init', target], { status: 2 }).stderr, /init.target_not_empty/u);
  assert.match(await readFile(join(target, 'changji.yaml'), 'utf8'), /未命名项目/u);
  assert.match(cli(['export', target], { status: 2 }).stderr, /export.no_shots/u);
});

test('结构化诊断和导出失败保留明确的退出码', async (t) => {
  const target = await fixtureProject(t);
  await writeFile(join(target, 'episodes/ep01/shots.yaml'), 'shots: [{id: s01, duration: -1, framing: 特写, action: 开门}]\n');
  const raw = cli(['check', target, '--format', 'json'], { status: 1 }).stdout;
  assert.equal(JSON.parse(raw).diagnostics[0].code, 'project.invalid_field');
  await replace(join(target, 'episodes/ep01/shots.yaml'), 'duration: -1', 'duration: 4, characters: [{id: ghost}]');
  assert.match(cli(['export', target, '-p', 'all'], { status: 2 }).stderr, /export.unresolved_reference/u);
  assert.ok(!(await readdir(target)).includes('exports'));
  assert.match(cli(['export', target, '-p', 'wrong'], { status: 2 }).stderr, /export.invalid_platform/u);
});

test('doctor 从子目录发现项目，并报告两种镜头来源冲突和缺失配置', async (t) => {
  const target = await fixtureProject(t);
  const episode = join(target, 'episodes', 'ep01');
  const { stdout } = cli(['doctor'], { cwd: episode });
  assert.match(stdout, /Node\.js .*要求 >=22\.13\.0/u);
  assert.match(stdout, /项目结构通过/u);

  const shot = 'id: s01\nduration: 4\nframing: 近景\naction: 开门\n';
  await mkdir(join(episode, 'shots'));
  await writeFile(join(episode, 'shots', '01.yaml'), shot);
  await writeFile(join(episode, 'shots.yaml'), 'shots: []\n');
  assert.match(cli(['doctor', target], { status: 1 }).stdout, /episode\.shot_sources_conflict/u);

  const empty = await tempDirectory(t);
  assert.match(cli(['doctor', empty], { status: 1 }).stdout, /project\.not_found/u);
});

test('doctor 按版本段比较 Node.js 最低版本', async (t) => {
  const target = await fixtureProject(t);
  for (const [version, status] of [['22.9.0', 1], ['22.13.0', 0], ['23.0.0', 0]]) {
    const override = `Object.defineProperty(process.versions, 'node', { value: '${version}' })`;
    const nodeArgs = ['--import', `data:text/javascript,${encodeURIComponent(override)}`];
    const { stdout } = cli(['doctor', target], { status, nodeArgs });
    assert.match(stdout, /项目结构通过/u);
    if (status === 1) assert.match(stdout, /doctor\.node_version/u);
  }
});

test('分集导出可附带一份可用电子表格打开的 CSV', async (t) => {
  const target = await tempDirectory(t);
  cli(['init', target]);
  const shot = join(target, 'episodes', 'ep02', 'shots', '01.yaml');
  await replace(shot, 'prompt: 暖灯照到唐姨袖口反光条时切近。', 'prompt: |-\n  =1+1, "引号"\n  第二行');
  const { stdout } = cli(['export', target, '-p', 'kling,doubao', '-e', 'ep02', '--shot-list']);
  assert.match(stdout, /已导出分镜表/u);
  const output = join(target, 'exports');
  assert.deepEqual((await readdir(output)).sort(), [
    'prompts-doubao-ep02.md', 'prompts-kling-ep02.md', 'shots-ep02.csv',
  ]);
  const csv = await readFile(join(output, 'shots-ep02.csv'), 'utf8');
  assert.match(csv, /^\uFEFF"剧集 ID",/u);
  assert.match(csv, /"ep02",2,"留个位置","s01","counter","中景",5,/u);
  assert.match(csv, /"'=1\+1, ""引号""\r\n第二行"\r\n/u);
  assert.doesNotMatch(csv, /"ep01"/u);

  cli(['export', target, '-p', 'jimeng', '--shot-list']);
  assert.match(await readFile(join(output, 'shots.csv'), 'utf8'), /"ep01",1,/u);
});

test('根命令、子命令和所有别名的帮助为简体中文', () => {
  for (const command of ['', 'init', 'check', 'validate', 'prompt', 'export', 'status', 'overview',
    'characters', 'cast', 'episodes', 'list', 'stats', 'rules', 'doctor']) {
    const { stdout } = cli([...(command ? [command] : []), '--help']);
    assert.match(stdout, /^用法：changji/u);
    assert.match(stdout, /选项：/u);
    assert.match(stdout, /显示帮助/u);
    assert.doesNotMatch(stdout, /\[options\]|Usage:|Arguments:|^  path\s/mu);
  }
  assert.match(cli(['--version']).stdout, /^0\.1\.0\s*$/u);
  assert.match(cli(['unknown'], { status: 2 }).stderr, /\[cli\.usage\].*未知命令/u);
  assert.match(cli(['check', '--format'], { status: 2 }).stderr, /缺少参数值/u);
});

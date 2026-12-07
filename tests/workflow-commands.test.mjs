import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { test } from 'node:test';
import { binary, cli, fixtureProject, fixtureRoot, replace, tempDirectory, workspace } from './helpers.mjs';

test('init 帮助列出三种模板，显式 empty 与 --empty 内容一致', async (t) => {
  const temp = await tempDirectory(t);
  const help = cli(['init', '--help']).stdout;
  for (const template of ['night-shift', 'orbital-repair', 'empty']) assert.ok(help.includes(template));
  const explicit = join(temp, '带空格的草稿');
  const shorthand = join(temp, '另一个草稿');
  assert.equal(cli(['init', explicit, '--template', 'empty']).stderr, '');
  cli(['init', shorthand, '--empty']);
  for (const file of ['changji.yaml', '.gitignore', 'bible/synopsis.md', 'glossary/terms.yaml']) {
    assert.deepEqual(await readFile(join(explicit, file)), await readFile(join(shorthand, file)));
  }
});

test('缺少动作的生成镜头仍可加载，补上动作后严格检查通过', async (t) => {
  const root = await fixtureProject(t);
  const file = join(root, 'episodes/ep01/shots.yaml');
  cli(['add', 'shot', 'ep01', '--project', root, '--duration', '8']);
  const draft = cli(['check', root, '--format', 'json', '--strict'], { status: 1 });
  const { diagnostics } = JSON.parse(draft.stdout);
  assert.ok(diagnostics.some(({ code }) => code === 'shot.missing_action'));
  await replace(file, 'action: 待补充镜头动作。', 'action: 林乔打开手里的纸条。');
  cli(['check', root, '--strict']);
  await replace(file, 'action: 林乔打开手里的纸条。', 'action: [纸条]');
  const invalid = cli(['check', root, '--format', 'json'], { status: 1 });
  assert.equal(JSON.parse(invalid.stdout).diagnostics[0].code, 'project.invalid_field');
});

test('watch --once 从子目录发现项目并复用 check 输出和严格退出码', async () => {
  const root = join(workspace, 'examples/orbital-repair');
  const cwd = join(root, 'episodes/ep01');
  assert.match(cli(['watch', '--help']).stdout, /--once[\s\S]+--strict/u);
  for (const [flags, status] of [[[], 0], [['--strict'], 1]]) {
    const check = cli(['check', ...flags], { cwd, status });
    assert.equal(cli(['watch', '--once', ...flags], { cwd, status }).stdout, check.stdout);
  }
});

test('watch --once 和持续监视都拒绝没有配置的路径', async (t) => {
  const root = await tempDirectory(t);
  const check = cli(['check', root], { status: 1 });
  assert.equal(cli(['watch', root, '--once'], { status: 1 }).stdout, check.stdout);
  assert.match(cli(['watch', root], { status: 1 }).stdout, /project.not_found/u);
});

test('watch 持续检查原子替换、新增和删除，忽略输出并以最后一次检查的状态结束', { timeout: 15000 }, async (t) => {
  const root = await tempDirectory(t);
  const config = join(root, 'changji.yaml');
  await copyFile(join(fixtureRoot, 'project/changji.yaml'), config);
  // Windows 无法通过 child.kill 发送可捕获的 SIGINT，改从子进程内部触发相同的处理器。
  const sendSignal = "process.stdin.once('data', () => { process.stdin.pause(); process.emit('SIGINT'); });";
  const child = spawn(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(sendSignal)}`,
    binary, 'watch', root, '--strict'], { stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = once(child, 'close');
  t.after(async () => { if (child.exitCode === null) child.kill(); await closed; });
  let output = '';
  let errors = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { errors += chunk; });
  const seen = async (pattern) => {
    for (let attempt = 0; attempt < 120; attempt++) {
      if (pattern.test(output)) return;
      if (child.exitCode !== null) break;
      await setTimeout(40);
    }
    assert.match(output, pattern, errors);
  };
  const checks = () => output.match(/检查完成/gu)?.length ?? 0;
  await seen(/正在监视项目源文件/u);
  const invalid = join(root, '.changji.yaml.tmp');
  await writeFile(invalid, 'version: [\n');
  await rename(invalid, config);
  await seen(/project\.invalid_yaml[\s\S]+检查完成：1 个错误/u);

  await copyFile(join(fixtureRoot, 'project/changji.yaml'), config);
  await seen(/检查完成：1 个错误[\s\S]+检查完成：0 个错误/u);
  const count = checks();
  await mkdir(join(root, 'exports'));
  await writeFile(join(root, 'exports/summary.md'), '# 忽略生成报告');
  await setTimeout(700);
  assert.equal(checks(), count);

  const episode = join(root, 'episodes/ep01');
  await mkdir(episode, { recursive: true });
  await seen(/project\.read_failed[\s\S]+检查完成：1 个错误/u);
  await copyFile(join(fixtureRoot, 'project/episodes/ep01/episode.yaml'), join(episode, 'episode.yaml'));
  await seen(/episode\.missing_refs[\s\S]+检查完成：[1-9]/u);
  await unlink(join(episode, 'episode.yaml'));
  await seen(/episode\.missing_refs[\s\S]+project\.read_failed[\s\S]+检查完成：1 个错误/u);
  child.stdin.end('stop');
  assert.deepEqual(await closed, [1, null], errors);
});

for (const template of ['night-shift', 'orbital-repair', 'empty']) {
  test(`${template} 的中文项目报告与快照一致`, async (t) => {
    const root = await tempDirectory(t);
    cli(['init', root, '--template', template]);
    const expected = (await readFile(join(fixtureRoot, 'reports', `${template}.md`), 'utf8')).replaceAll('\r\n', '\n');
    assert.equal(cli(['report', root]).stdout, expected);
    assert.match(cli(['report', root, '--out', '评审/报告.md']).stdout, /已生成项目报告/u);
    assert.equal(await readFile(join(root, '评审/报告.md'), 'utf8'), expected);
  });
}

test('report 可更新绝对输出路径，转义项目 Markdown，并限制诊断明细', async (t) => {
  const temp = await tempDirectory(t);
  const root = join(temp, 'draft');
  cli(['init', root, '--template', 'empty']);
  await replace(join(root, 'changji.yaml'), 'title: 未命名项目', 'title: "冒号 | <标签>"');
  cli(['add', 'episode', 'ep01', '--project', root, '--title', '雨棚 | 另一侧']);
  cli(['generate', 'shots', 'ep01', '--project', root, '--count', '8']);
  const file = join(temp, '报告.md');
  const stdout = cli(['report', root]).stdout;
  assert.match(stdout, /# 冒号 &#124; &#60;标签&#62;/u);
  assert.match(stdout, /雨棚 &#124; 另一侧/u);
  assert.match(stdout, /8 个错误，8 个警告，3 条提示/u);
  assert.equal((stdout.match(/^- (错误|警告|提示) · /gmu) ?? []).length, 10);
  assert.match(stdout, /另有 9 条诊断/u);
  await writeFile(file, '旧报告');
  cli(['report', root, '-o', file]);
  assert.equal(await readFile(file, 'utf8'), stdout);
});

test('report 在项目结构损坏时返回 1，保留现有输出文件', async (t) => {
  const root = await tempDirectory(t);
  const file = join(root, 'report.md');
  await writeFile(join(root, 'changji.yaml'), 'version: [\n');
  await writeFile(file, '前一次报告');
  assert.match(cli(['report', root, '--out', file], { status: 1 }).stdout, /project\.invalid_yaml/u);
  assert.equal(await readFile(file, 'utf8'), '前一次报告');
});

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { cli, fixtureProject, replace, tempDirectory } from './helpers.mjs';

test('fix 默认预览两个练习改动，--yes 修复后可严格检查并可安全重跑', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root, '--template', 'night-shift']);
  const shot = join(root, 'episodes/ep01/shots.yaml');
  const script = join(root, 'episodes/ep02/script.md');
  const before = [await readFile(shot), await readFile(script)];
  const preview = cli(['fix', root]).stdout;
  assert.match(preview, /齐肩卷发.*齐耳黑色直发/u);
  assert.match(preview, /热柜.*热饮柜/u);
  assert.match(preview, /预览：将更新 2 个文件/u);
  assert.deepEqual([await readFile(shot), await readFile(script)], before);
  assert.match(cli(['fix', root, '--dry-run', '--yes'], { status: 2 }).stderr, /fix.conflicting_options/u);
  assert.match(cli(['fix', root, '--yes']).stdout, /已更新 2 个文件/u);
  cli(['check', root, '--strict']);
  assert.match(cli(['fix', root, '--yes']).stdout, /没有可自动修复/u);
});

test('词表修复保留 Markdown 前置元数据、BOM、代码、链接和 CRLF', async (t) => {
  const root = await fixtureProject(t);
  const script = join(root, 'episodes/ep01/script.md');
  const before = '\uFEFF---\r\nnotes: 热柜\r\n---\r\n热柜旁\r\n`热柜`\r\n[热柜](https://example.invalid/)\r\n~~~yaml\r\n热柜\r\n~~~\r\n<!-- 热柜 -->\r\n热饮柜与热柜。\r\n';
  await writeFile(script, before);
  cli(['fix', root, '--yes']);
  assert.equal(await readFile(script, 'utf8'), before.replace('热柜旁', '热饮柜旁').replace('热饮柜与热柜。', '热饮柜与热饮柜。'));
});

test('词表与外观修复在独立镜头中保留注释、锚点、未知属性和值类型', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root]);
  const shot = join(root, 'episodes/ep02/shots/04.yaml');
  await writeFile(shot, [
    '# 保留原镜头', 'id: s04', 'duration: 6', 'framing: 近景', 'location: awning',
    'characters:', '  - id: chen-mo', '    appearance: {发型: 长卷发, 外套标签: 黄色}',
    'action: &original 热柜响了', 'prompt: 热柜 # 保留提示注释', 'custom: *original', '',
  ].join('\n'));
  cli(['fix', root, '--yes']);
  const raw = await readFile(shot, 'utf8');
  assert.match(raw, /^# 保留原镜头/u);
  assert.match(raw, /action: &original 热柜响了/u);
  assert.match(raw, /prompt: 热饮柜 # 保留提示注释/u);
  assert.match(raw, /外套标签: 黄色/u);
  assert.doesNotMatch(raw, /发型: 长卷发/u);
  assert.match(raw, /custom: \*original/u);
});

test('fix 尊重关闭的规则，且不会用早期镜头猜测缺少锁定的属性', async (t) => {
  const root = await fixtureProject(t);
  const config = join(root, 'changji.yaml');
  const shot = join(root, 'episodes/ep01/shots.yaml');
  const input = [
    'shots:',
    '  - {id: s01, duration: 4, framing: 中景, location: shop, action: 热柜, characters: [{id: lin, appearance: {眼色: 黑色, 发型: 长发}}]}',
    '  - {id: s02, duration: 4, framing: 中景, location: shop, action: 热柜, characters: [{id: lin, appearance: {眼色: 棕色}}]}', '',
  ].join('\n');
  await writeFile(shot, input);
  await replace(config, 'rules: {}', 'rules:\n  glossary.term_inconsistency: false\n  character.appearance_drift: false');
  assert.match(cli(['fix', root, '--yes']).stdout, /没有可自动修复/u);
  assert.equal(await readFile(shot, 'utf8'), input);
  await replace(config, 'character.appearance_drift: false', 'character.appearance_drift: true');
  cli(['fix', root, '--yes']);
  const raw = await readFile(shot, 'utf8');
  assert.match(raw, /发型: 齐耳黑发/u);
  assert.match(raw, /眼色: 棕色/u);
  assert.match(raw, /action: 热柜/u);
});

test('fix 只归一无歧义的姓名和说话人标签，保留原对白及无法确认的标注', async (t) => {
  const root = await fixtureProject(t);
  const shot = join(root, 'episodes/ep01/shots.yaml');
  await replace(join(root, 'characters/lin.md'), 'aliases: [小乔]', 'aliases: [小乔, Qiao, Ghost]');
  await replace(join(root, 'characters/chen.yaml'), 'name: 陈默', 'name: 陈默\naliases: [Ghost]');
  await writeFile(shot, [
    'shots:',
    '  - id: s01', '    duration: 4', '    framing: 中景', '    location: shop', '    action: 开门',
    '    characters: [{id: lin, name: 小乔}]',
    '    dialogue: |-', '      LIN ：正文里的 LIN 不动。', '      qIaO: 我来。', '      GHOST：继续。', '      路人：等等。',
    '  - {id: s02, duration: 4, framing: 中景, location: shop, action: 转身, characters: [{id: lin, name: 林乔}, {id: chen, name: 陈墨}]}', '',
  ].join('\n'));
  const original = await readFile(shot, 'utf8');
  const preview = cli(['fix', root]).stdout;
  assert.match(preview, /小乔.*林乔/u);
  assert.match(preview, /qIaO.*林乔/u);
  assert.doesNotMatch(preview, /GHOST|陈墨|路人/u);
  assert.equal(await readFile(shot, 'utf8'), original);
  cli(['fix', root, '--yes']);
  const modified = await readFile(shot, 'utf8');
  assert.match(modified, /name: 林乔/u);
  assert.match(modified, /林乔 ：正文里的 LIN 不动。\n      林乔: 我来。\n      GHOST：继续。\n      路人：等等。/u);
  assert.match(modified, /name: 陈墨/u);
  assert.match(cli(['fix', root]).stdout, /没有可自动修复/u);
});

test('fix 的全角词表变体使用显式映射，保留相邻编号与已登记的推荐词', async (t) => {
  const root = await fixtureProject(t);
  const script = join(root, 'episodes/ep01/script.md');
  await writeFile(join(root, 'glossary/terms.yaml'),
    'terms: [{preferred: 一号柜, variants: [CAB-1]}, {preferred: ＣＡＢ－２, variants: [备用柜]}]\n');
  await writeFile(script, '取出ＣＡＢ－１和CAB-1，ＣＡＢ－１０旁是ＣＡＢ－２。\n');
  cli(['fix', root, '--yes']);
  assert.equal(await readFile(script, 'utf8'), '取出一号柜和一号柜，ＣＡＢ－１０旁是ＣＡＢ－２。\n');
  assert.match(cli(['fix', root, '--yes']).stdout, /没有可自动修复/u);
});

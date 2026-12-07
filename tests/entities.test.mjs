import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadProject } from '../packages/core/dist/index.js';
import { cli, fixtureProject, fixtureRoot, tempDirectory } from './helpers.mjs';

for (const [kind, directory, label] of [['prop', 'props', '道具'], ['location', 'locations', '地点']]) {
  test(`add ${kind} 创建缺失的目录、写入可读资料卡并支持从子目录发现项目`, async (t) => {
    const root = await tempDirectory(t);
    await copyFile(join(fixtureRoot, 'project/changji.yaml'), join(root, 'changji.yaml'));
    const child = join(root, 'draft');
    await mkdir(child);
    const result = cli(['add', kind, 'new-card', '--name', ' 红灯 ', '--description', ' 一闪一灭 '], { cwd: child });
    assert.match(result.stdout, new RegExp(`已创建${label}卡`, 'u'));
    const card = (await loadProject(root))[directory].get('new-card');
    assert.deepEqual([card.name, card.description, card.source.file], ['红灯', '一闪一灭', `${directory}/new-card.yaml`]);
  });

  test(`add ${kind} 按资料卡 ID 防止覆盖其他扩展名的卡`, async (t) => {
    const root = await fixtureProject(t);
    const file = join(root, directory, 'previous.md');
    const raw = '---\nid: existing\nname: 原卡\n---\n\n已确认的内容。\n';
    await writeFile(file, raw);
    const result = cli(['add', kind, 'existing', '--name', '重复', '--project', root], { status: 2 });
    assert.match(result.stderr, new RegExp(`add\\.${kind}_exists`, 'u'));
    assert.equal(await readFile(file, 'utf8'), raw);
    assert.ok(!(await readdir(join(root, directory))).includes('existing.yaml'));
  });

  test(`add ${kind} 的中文帮助、必填名称和跨平台 ID 校验`, async (t) => {
    const root = await fixtureProject(t);
    assert.match(cli(['add', kind, '--help']).stdout, new RegExp(`${label}名称（必填）`, 'u'));
    assert.match(cli(['add', kind, 'desk', '--project', root], { status: 2 }).stderr, /缺少必需选项/u);
    for (const id of ['../outside', 'con']) {
      assert.match(cli(['add', kind, id, '--name', label, '--project', root], { status: 2 }).stderr, /add.invalid_id/u);
    }
    assert.match(cli(['add', kind, 'desk', '--name', ' ', '--project', root], { status: 2 }).stderr, /add.empty_value/u);
  });
}

const glossaryPath = 'glossary/terms.yaml';

async function glossaryFixture(t, fixture) {
  const root = await fixtureProject(t);
  const file = join(root, glossaryPath);
  await copyFile(join(fixtureRoot, 'entities', `glossary-${fixture}.yaml`), file);
  return { root, file };
}

function addGlossary(root, from, to, status = 0) {
  return cli(['add', 'glossary', from, to, '--project', root], { status });
}

test('add glossary 从缺失文件创建词表，新增规则可立即检查并修复', async (t) => {
  const root = await tempDirectory(t);
  assert.match(cli(['add', 'glossary', '--help']).stdout, /原写法[\s\S]+推荐写法/u);
  await copyFile(join(fixtureRoot, 'project/changji.yaml'), join(root, 'changji.yaml'));
  assert.match(addGlossary(root, '热柜', '热饮柜').stdout, /已追加统一用词/u);
  await mkdir(join(root, 'bible'));
  const file = join(root, 'bible/world.md');
  await writeFile(file, '店员在每天交班前数清热柜里的饮料，并把记录留在柜台。\n');
  assert.match(cli(['check', root]).stdout, /glossary.term_inconsistency/u);
  cli(['fix', root, '--yes']);
  assert.match(await readFile(file, 'utf8'), /数清热饮柜/u);
  assert.doesNotMatch(cli(['check', root]).stdout, /glossary.term_inconsistency/u);
});

test('add glossary 合并变体、追加推荐词并保留注释、字段、BOM 和 CRLF', async (t) => {
  const { root, file } = await glossaryFixture(t, 'comments');
  await writeFile(file, '\uFEFF' + (await readFile(file, 'utf8')).replace(/\r?\n/gu, '\r\n'));
  addGlossary(root, '暖柜', '热饮柜');
  addGlossary(root, '钥匙扣', '钥匙圈');
  const updated = await readFile(file, 'utf8');
  assert.match(updated, /^\uFEFF# 排版备注\r\n/u);
  assert.doesNotMatch(updated, /(?<!\r)\n/u);
  for (const marker of ['# 设定中的正式名称', '# 编辑保留', 'source: 剧组术语表', 'owner: 美术组']) assert.ok(updated.includes(marker));
  const { glossary } = await loadProject(root);
  assert.deepEqual(glossary.map(({ preferred, variants }) => [preferred, variants]), [
    ['热饮柜', ['热柜', '暖柜']], ['钥匙圈', ['钥匙扣']],
  ]);
  assert.match(addGlossary(root, ' 暖柜 ', '热饮柜').stdout, /已包含/u);
  assert.equal(await readFile(file, 'utf8'), updated);
});

test('add glossary 能为已有推荐词补上省略的 variants', async (t) => {
  const { root, file } = await glossaryFixture(t, 'no-variants');
  addGlossary(root, '暖柜', '热饮柜');
  assert.deepEqual((await loadProject(root)).glossary[0].variants, ['暖柜']);
  assert.match(await readFile(file, 'utf8'), /usage: 柜台旁的设备/u);
});

test('add glossary 拒绝自替换、变体冲突及推荐词和变体互换', async (t) => {
  const { root, file } = await glossaryFixture(t, 'comments');
  const before = await readFile(file, 'utf8');
  for (const [from, to, code] of [
    ['柜', '柜', 'same_term'], ['热柜', '暖柜', 'term_conflict'],
    ['热饮柜', '暖柜', 'term_conflict'], ['冷柜', '热柜', 'term_conflict'], [' ', '热饮柜', 'empty_value'],
  ]) {
    assert.ok(addGlossary(root, from, to, 2).stderr.includes(`[add.${code}]`));
  }
  assert.equal(await readFile(file, 'utf8'), before);
});

for (const fixture of ['anchored', 'aliased']) {
  test(`add glossary 跳过无法直接编辑的 YAML ${fixture} 节点`, async (t) => {
    const { root, file } = await glossaryFixture(t, fixture);
    const before = await readFile(file, 'utf8');
    assert.match(addGlossary(root, '暖柜', '热饮柜', 2).stderr, /add.terms_not_editable/u);
    assert.equal(await readFile(file, 'utf8'), before);
  });
}

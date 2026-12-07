import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { loadProject } from '../packages/core/dist/index.js';
import { cli, workspace } from './helpers.mjs';

test('parseScreenplay 识别中文场次、镜头与简化 Fountain', async () => {
  const { parseScreenplay } = await import(pathToFileURL(join(workspace, 'packages/core/dist/screenplay.js')).href);
  const source = await readFile(join(workspace, 'examples/scripts/凌晨四点十七分.md'), 'utf8');
  const draft = parseScreenplay(source, 'fallback', '试导入');
  assert.equal(draft.title, '试导入');
  assert.ok(draft.episodes.length >= 2);
  assert.ok(draft.characters.length >= 2);
  assert.ok(draft.episodes[0].shots.length >= 2);
  assert.ok(draft.episodes.some((episode) => episode.shots.some((shot) => shot.dialogue || shot.action)));
  assert.deepEqual(draft.characters.map(({ name }) => name), ['许知微', '严春', '周竞']);
  assert.deepEqual(draft.characters[0].aliases, ['小许']);
  assert.equal(draft.characters[0].appearanceLock['标记'], '左眉尾有一道浅疤');
  assert.equal(draft.characters[1].appearanceLock['发型'], '花白短发');
  assert.deepEqual(draft.characters[2].aliases, ['ZHOU JING']);
  assert.ok(draft.episodes[0].shots.some(({ dialogue }) => dialogue?.includes('许知微：昨晚只有一次巡检')));
  assert.ok(draft.episodes[1].shots.some(({ dialogue }) => dialogue?.includes('周竞：从右边拍')));
});

test('import 可 dry-run，并可写入后被 status/check 加载', async () => {
  const target = await mkdtemp(join(tmpdir(), 'changji-import-'));
  try {
    const preview = cli(['import', join(workspace, 'examples/scripts/凌晨四点十七分.md'), target, '--dry-run']);
    assert.match(preview.stdout, /导入预览/);
    const written = cli(['import', join(workspace, 'examples/scripts/凌晨四点十七分.md'), target, '--force']);
    assert.match(written.stdout, /已导入/);
    assert.match(cli(['status', target]).stdout, /剧集|镜头|角色/);
    const project = await loadProject(target);
    assert.equal(project.characters.size, 3);
    const [first, second] = project.episodes;
    const props = [...project.props.values()];
    const tagged = props.find(({ name }) => name === '防水回执袋');
    const phone = props.find(({ name }) => name === '手机');
    assert.ok(first.props.includes(tagged.id));
    assert.ok(first.shots.some(({ props: ids }) => ids.includes(tagged.id)));
    assert.ok(second.props.includes(phone.id));
    assert.ok(!first.props.includes(phone.id));
    assert.match(first.script.text, /小许（压低声音）：昨晚只有一次巡检/u);
    assert.match(first.script.text, /【道具：防水回执袋】/u);
    const { diagnostics } = JSON.parse(cli(['check', target, '--format', 'json'], { status: 1 }).stdout);
    assert.ok(diagnostics.some(({ code }) => code === 'location.undefined_in_shot'));
    assert.ok(diagnostics.some(({ code }) => code === 'prop.appear_disappear'));
    assert.ok(!diagnostics.some(({ code }) => ['episode.missing_refs', 'dialogue.orphan_speaker', 'prop.unregistered_mention'].includes(code)));
    assert.match(cli(['review', target, '--once']).stdout, /修复建议/u);
    cli(['export', target, '--episode', 'ep01']);
    for (const platform of ['jimeng', 'kling', 'generic']) {
      const pack = await readFile(join(target, `exports/prompts-${platform}-ep01.md`), 'utf8');
      assert.match(pack, /齐耳黑色直发[\s\S]*防水回执袋|防水回执袋[\s\S]*齐耳黑色直发/u);
    }
    assert.match(await readFile(join(target, 'exports/characters-lock-ep01.md'), 'utf8'), /服装与妆容锁定/u);
  } finally {
    await rm(target, { recursive: true, force: true });
  }
});

test('导入处理场景后的地点字段、明确别名及仅在对白提到的道具', async () => {
  const { parseScreenplay } = await import('../packages/core/dist/index.js');
  const draft = parseScreenplay([
    '角色设定：李珂（别名：小李；外观：发型：短发、肤色：深棕）、Ada',
    '场次 1', '地点：器材室', '出场：小李、Ada', '△小李打开柜门。', '小李：钥匙在谁那儿？',
    '场景：走廊', '△Ada拿起【道具：访客证】。', 'Ada：收到。', '',
  ].join('\n'), '自测');
  assert.deepEqual(draft.locations.map(({ name }) => name), ['器材室', '走廊']);
  assert.deepEqual(draft.characters.map(({ name }) => name), ['李珂', 'Ada']);
  assert.equal(draft.characters[0].appearanceLock['肤色'], '深棕');
  const [key, badge] = ['钥匙', '访客证'].map((name) => draft.props.find((prop) => prop.name === name).id);
  const [episode] = draft.episodes;
  assert.deepEqual(new Set(episode.props), new Set([key, badge]));
  assert.deepEqual(episode.shots.map(({ props }) => props), [[], [badge]]);
  assert.match(episode.shots[0].dialogue, /^李珂：/u);
});

test('import --help 为简体中文', () => {
  const help = cli(['import', '--help']);
  assert.match(help.stdout, /剧本文件/);
  assert.match(help.stdout, /dry-run|预览|列出/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadProject } from '../packages/core/dist/index.js';
import { createPromptPackage, PromptError, serializeCharactersLock, serializePromptPackage } from '../packages/exporters/dist/index.js';
import { sampleRoot } from './helpers.mjs';

const expected = {
  jimeng: '人物一致性锁定',
  kling: '主体与外观锁定',
  generic: '角色与服化',
  xiaoyunque: '角色锚点',
  doubao: '角色固定设定',
};
for (const [platform, label] of Object.entries(expected)) {
  test(`${platform} 提示词来自固定角色卡，且可序列化 Markdown 与 JSON`, async () => {
    const project = await loadProject(sampleRoot);
    const pack = createPromptPackage(project, platform, [project.episodes[0]]);
    assert.equal(pack.episodes.length, 1);
    assert.equal(pack.episodes[0].shots.length, 4);
    const { prompt } = pack.episodes[0].shots[2];
    assert.ok(prompt.includes(label));
    assert.match(prompt, /发型=齐耳黑色直发/u);
    assert.match(prompt, /服装=深绿围裙配米色衬衫/u);
    assert.match(prompt, /黄铜钥匙/u);
    assert.match(prompt, /克制表演/u);
    assert.match(prompt, /还没到点/u);
    assert.doesNotMatch(prompt, /齐肩卷发/u);
    assert.match(serializePromptPackage(pack, 'md'), /### s03 · 近景 · 6 秒/u);
    assert.deepEqual(JSON.parse(serializePromptPackage(pack, 'json')), pack);
  });
}

test('未知镜头角色无法生成缺少锁定外观的提示词', async () => {
  const project = await loadProject(sampleRoot);
  project.episodes[0].shots[0].characters[0].id = 'ghost';
  assert.throws(() => createPromptPackage(project, 'jimeng'), (error) =>
    error instanceof PromptError && error.code === 'export.unresolved_reference'
      && error.message.includes('shots[0].characters[0].id'));
});

test('角色卡和提示词沿用同一场次已有服化，换场留待补全', async () => {
  const project = await loadProject(sampleRoot);
  const [episode] = project.episodes;
  const person = episode.shots[0].characters.find(({ id }) => id === 'chen-mo');
  const base = { ...person, clothing: undefined, makeup: undefined };
  const original = { ...episode.shots[0], characters: [{ ...base, clothing: '墨蓝雨衣', makeup: '淡妆' }] };
  episode.shots = [
    original,
    { ...original, id: 'no-cast', characters: [] },
    { ...original, id: 'carry', characters: [base] },
    { ...original, id: 'changed', characters: [{ ...base, clothing: '米色外套', changeReason: '进门后换外套' }] },
    { ...original, id: 'next', scene: 'next', characters: [base] },
  ];
  const pack = createPromptPackage(project, 'generic', [episode]);
  assert.match(pack.episodes[0].shots[2].prompt, /服装=墨蓝雨衣；妆容=淡妆/u);
  assert.match(pack.episodes[0].shots[3].prompt, /服装=米色外套；妆容=淡妆/u);
  assert.doesNotMatch(pack.episodes[0].shots[4].prompt, /墨蓝雨衣|米色外套|淡妆/u);
  const card = serializeCharactersLock(project, 'md', [episode]);
  assert.match(card, /固定外观[\s\S]*发型：[\s\S]*服装与妆容锁定[\s\S]*s01、carry[\s\S]*服装：墨蓝雨衣/u);
  assert.match(card, /变化说明：进门后换外套[\s\S]*镜头 next[\s\S]*服装：待补充/u);
  assert.doesNotMatch(card, /（ep02）/u);
});

test('Markdown 代码块包含反引号提示时仍可完整复制', async () => {
  const project = await loadProject(sampleRoot);
  const pack = createPromptPackage(project, 'doubao');
  pack.episodes[0].shots[0].prompt = '含有 ' + '`'.repeat(4) + ' 的文字';
  assert.ok(serializePromptPackage(pack, 'md').includes('`'.repeat(5) + 'text'));
});

import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { generateDraft, loadProject } from '../packages/core/dist/index.js';
import { cli, tempDirectory } from './helpers.mjs';

const night = '凌晨便利店里，一个客人怎么也不走';
const signal = '火星基地的巡检员收到来自明天的求救信号';
const wedding = '婚宴上，送错名单的快递员发现两家长辈被安排到了同一个座位';
const family = '名叫罗玲的修表匠在老宅发现失联父亲的来信，母亲不让她拆开。';
const garden = '月球农场的机器人偷种一朵会发光的花';

async function projectFiles(root) {
  const files = await readdir(root, { recursive: true, withFileTypes: true });
  return files.filter((file) => file.isFile()).map((file) => relative(root, join(file.parentPath, file.name))).sort();
}

test('同一创意两次生成逐文件一致，默认 8 集且能检查、审阅、修复和导出', async (t) => {
  const parent = await tempDirectory(t);
  const first = join(parent, 'changji-draft');
  const second = join(parent, '再写一次');
  assert.match(cli(['draft', '--idea', night], { cwd: parent }).stdout, /生成校验：0 个错误，0 个警告/);
  cli(['draft', second, '--idea', night]);
  const files = await projectFiles(first);
  assert.deepEqual(await projectFiles(second), files);
  for (const file of files) assert.deepEqual(await readFile(join(first, file)), await readFile(join(second, file)), file);

  for (const path of ['.gitignore', 'changji.yaml', 'bible/synopsis.md', 'bible/world.md', 'bible/style.md', 'glossary/terms.yaml']) {
    assert.ok((await readFile(join(first, path), 'utf8')).trim(), path);
  }
  const project = await loadProject(first);
  const repeated = await loadProject(second);
  assert.equal(project.episodes.length, 8);
  assert.ok(project.characters.size >= 3 && project.characters.size <= 6);
  assert.deepEqual([...project.characters.keys()], [...repeated.characters.keys()]);
  assert.equal(new Set(project.episodes.map(({ name }) => name)).size, 8);
  assert.match(project.bible.find(({ source }) => source.file === 'bible/synopsis.md').text, /凌晨便利店里，一个客人怎么也不走/u);
  const spoken = new Set();
  for (const [index, episode] of project.episodes.entries()) {
    assert.equal(episode.id, `ep0${index + 1}`);
    for (const name of ['episode.yaml', 'script.md', 'shots.yaml']) {
      assert.ok((await readFile(join(first, 'episodes', episode.id, name), 'utf8')).trim());
    }
    assert.match(episode.description, /收尾/u);
    assert.ok(episode.shots.length >= 4 && episode.shots.length <= 8);
    assert.deepEqual(new Set(episode.characters), new Set(episode.shots.flatMap(({ characters }) => characters.map(({ id }) => id))));
    assert.deepEqual(new Set(episode.locations), new Set(episode.shots.map(({ location }) => location)));
    assert.deepEqual(new Set(episode.props), new Set(episode.shots.flatMap(({ props }) => props)));
    for (const shot of episode.shots) {
      assert.ok(shot.duration > 0 && shot.framing && shot.action.length > 10);
      assert.ok(episode.script.text.includes(shot.action) && episode.script.text.includes(shot.dialogue));
      assert.ok(project.locations.has(shot.location) && episode.locations.includes(shot.location));
      assert.ok(shot.props.every((id) => project.props.has(id) && episode.props.includes(id)));
      const speaker = shot.characters.find(({ name }) => shot.dialogue.startsWith(`${name}：`));
      assert.ok(speaker);
      spoken.add(speaker.id);
      for (const person of shot.characters) {
        const card = project.characters.get(person.id);
        assert.ok(card?.name && card.aliases.length && card.personality && Object.keys(card.appearanceLock).length);
        assert.equal(person.name, card.name);
        assert.ok(person.clothing && episode.characters.includes(person.id));
      }
    }
  }
  assert.equal(spoken.size, project.characters.size);
  const { diagnostics, summary } = JSON.parse(cli(['check', first, '--strict', '--format', 'json']).stdout);
  assert.deepEqual(diagnostics, []);
  assert.deepEqual(summary, { error: 0, warn: 0, info: 0 });
  assert.deepEqual(JSON.parse(cli(['review', first, '--json']).stdout), []);
  cli(['fix', first, '--dry-run']);
  cli(['export', first, '--platform', 'jimeng,kling,generic', '--format', 'json']);
  for (const platform of ['jimeng', 'kling', 'generic']) {
    const pack = JSON.parse(await readFile(join(first, 'exports', `prompts-${platform}.json`), 'utf8'));
    assert.equal(pack.episodes.length, 8);
    assert.ok(pack.episodes[0].shots[0].prompt.includes(project.episodes[0].shots[0].action));
  }
});

test('不同创意有各自的冲突和场景，缩短集数时保留开端、反转、选择和结局', () => {
  const distinctPivots = [
    [night, /夜班工资|半个月夜班钱/u, /便利店/u],
    [signal, /公开广播/u, /火星基地/u],
    [wedding, /两位家长|加了一把椅子/u, /婚宴/u],
    [family, /退过一次信/u, /老宅/u],
    [garden, /会发光的花|遮住了这边的光/u, /月球农场/u],
  ];
  const titles = new Set();
  const casts = new Set();
  for (const [idea, pivot, place] of distinctPivots) {
    const complete = generateDraft(idea, { episodes: 12 });
    titles.add(complete.title);
    casts.add(complete.characters.map(({ name }) => name).join(','));
    assert.ok(complete.locations.some(({ name }) => place.test(name)));
    for (let episodes = 4; episodes <= 12; episodes++) {
      const shortened = generateDraft(idea, { episodes });
      assert.equal(shortened.episodes.length, episodes);
      const available = new Map(shortened.episodes.map((episode) => [episode.name, episode]));
      for (const index of [0, 4, 8, 11]) assert.ok(available.has(complete.episodes[index].name));
      assert.match(available.get(complete.episodes[4].name).script, pivot);
      assert.equal(new Set(shortened.episodes.flatMap(({ shots }) => shots.map(({ action }) => action))).size, episodes * 4);
    }
  }
  assert.equal(titles.size, distinctPivots.length);
  assert.equal(casts.size, distinctPivots.length);
  const plain = generateDraft(family);
  assert.equal(plain.characters[0].name, '罗玲');
  assert.match(plain.episodes[0].shots[0].action, /失联父亲的来信/u);
  assert.equal(generateDraft('凌晨便利店里，客人名叫王岚，一个晚上都不走').characters[1].name, '王岚');
  const comedy = generateDraft(family, { title: '灯还亮着', genre: '喜剧' });
  assert.equal(comedy.title, '灯还亮着');
  assert.match(comedy.bible.style, /喜剧/u);
  assert.notEqual(plain.episodes[0].shots.at(-1).prompt, comedy.episodes[0].shots.at(-1).prompt);
});

test('五种不同创意的 12 集项目通过严格检查', async (t) => {
  const parent = await tempDirectory(t);
  const source = join(parent, '创意.txt');
  await writeFile(source, '\uFEFF' + family + '\n', 'utf8');
  for (const [index, input] of [
    ['--idea', night], ['--idea', signal], ['--idea', wedding], ['--idea-file', source], ['--idea', garden],
  ].entries()) {
    const target = join(parent, `故事-${index}`);
    cli(['draft', target, ...input, '--episodes', '12', '--title', `第 ${index + 1} 个故事`]);
    const project = await loadProject(target);
    assert.equal(project.config.title, `第 ${index + 1} 个故事`);
    assert.equal(project.episodes.length, 12);
    assert.deepEqual(JSON.parse(cli(['check', target, '--strict', '--format', 'json']).stdout).diagnostics, []);
  }
});

test('draft 使用中文帮助并拒绝缺失、冲突或无效的参数', async (t) => {
  const root = await tempDirectory(t);
  const help = cli(['draft', '--help']).stdout;
  assert.match(help, /离线生成短剧项目/u);
  assert.match(help, /4 至 12 集/u);
  for (const [args, code] of [
    [[], 'idea'], [['--idea', '  '], 'idea'], [['--idea', night, '--idea-file', 'a.txt'], 'idea'],
    [['--idea', night, '--episodes', '3'], 'episodes'], [['--idea', night, '--episodes', '13'], 'episodes'],
    [['--idea', night, '--episodes', '4.2'], 'episodes'], [['--idea', night, '--title', '  '], 'title'],
  ]) {
    assert.ok(cli(['draft', root, ...args], { status: 2 }).stderr.includes(`[draft.${code}]`));
    assert.deepEqual(await readdir(root), []);
  }
});

test('force 备份场记项目，并保护非项目目录、Git、链接、源文件和工作目录', async (t) => {
  const parent = await tempDirectory(t);
  const root = join(parent, 'project');
  await mkdir(root);
  const args = ['draft', root, '--idea', night, '--episodes', '4'];
  cli(args);
  await writeFile(join(root, '旧记录.txt'), '保留这份记录');
  assert.match(cli(args, { status: 2 }).stderr, /draft.target_not_empty/u);
  const replacement = cli([...args, '--force', '--title', '替换后']).stdout;
  const backup = (await readdir(parent)).find((name) => name.startsWith('project.backup-'));
  assert.ok(backup && replacement.includes(backup));
  assert.equal(await readFile(join(parent, backup, 'project', '旧记录.txt'), 'utf8'), '保留这份记录');
  assert.equal((await loadProject(root)).config.title, '替换后');

  const unrelated = join(parent, 'unrelated');
  await mkdir(unrelated);
  await writeFile(join(unrelated, 'notes.txt'), 'keep');
  assert.match(cli(['draft', unrelated, '--idea', night, '--force'], { status: 2 }).stderr, /draft.unsafe_target/u);
  assert.equal(await readFile(join(unrelated, 'notes.txt'), 'utf8'), 'keep');

  const link = join(parent, 'link');
  await symlink(root, link, process.platform === 'win32' ? 'junction' : 'dir');
  assert.match(cli(['draft', link, '--idea', night, '--force'], { status: 2 }).stderr, /draft.unsafe_target/u);

  const source = join(root, 'idea.txt');
  await writeFile(source, night);
  assert.match(cli(['draft', root, '--idea-file', source, '--force'], { status: 2 }).stderr, /draft.unsafe_target/u);
  assert.equal(await readFile(source, 'utf8'), night);
  assert.match(cli([...args, '--force'], { cwd: root, status: 2 }).stderr, /draft.unsafe_target/u);
  await mkdir(join(root, '.git'));
  assert.match(cli([...args, '--force'], { status: 2 }).stderr, /draft.unsafe_target/u);
  assert.equal((await loadProject(root)).config.title, '替换后');
});

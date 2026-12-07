import { link, mkdir, mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { loadConfig, loadEpisode, loadProject } from '@changji/core';
import type { Episode, Project } from '@changji/types';
import { isMap, isSeq } from 'yaml';
import { CliError, hasErrorCode, projectPath, safeWrite, templateDirectory, withProjectLock } from './files.js';
import { editableNode, renderYaml, yamlDocument, yamlText } from './yaml-files.js';

const idPattern = /^[a-z0-9][a-z0-9_-]*$/u;
const reservedName = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/iu;

function validateId(id: string): void {
  if (!idPattern.test(id) || reservedName.test(id) || id.length > 80) {
    throw new CliError('add.invalid_id', '标识须以小写英文字母或数字开头，只能包含小写英文字母、数字、下划线或短横线，最长 80 字符，且须可用作目录名。');
  }
}

function text(value: string, name: string): string {
  if (!value.trim()) throw new CliError('add.empty_value', `${name}需要填写内容。`);
  return value.trim();
}

export function positiveInteger(value: string, flag: string, maximum = Number.MAX_SAFE_INTEGER): number {
  const number = Number(value);
  if (!/^\d+$/u.test(value) || !Number.isSafeInteger(number) || number < 1 || number > maximum) {
    throw new CliError('add.invalid_number', `${flag} 应为 1 至 ${maximum} 之间的整数。`);
  }
  return number;
}

async function writeProject<T>(root: string, operation: (project: Project) => Promise<T>): Promise<T> {
  await loadConfig(root);
  return withProjectLock(root, async () => operation(await loadProject(root)));
}

export function requireEpisode(project: Project, id: string): Episode {
  const episode = project.episodes.find((entry) => entry.id === id);
  if (!episode) throw new CliError('episode.not_found', `找不到剧集“${id}”。可用 changji episodes 查看标识。`);
  return episode;
}

export interface CharacterOptions {
  name?: string;
  alias: string[];
  appearance: string[];
  description?: string;
  personality?: string;
  interactive?: boolean;
}

export async function addCharacter(root: string, id: string, options: CharacterOptions): Promise<string> {
  validateId(id);
  const appearance = [...options.appearance];
  const aliases = [...options.alias];
  let name = options.name;
  if (options.interactive || ((!name || !appearance.length) && process.stdin.isTTY && process.stdout.isTTY)) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new CliError('add.terminal_required', '交互输入需要终端。也可使用 --name 和 --appearance。');
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    try {
      name ??= await prompt.question('角色姓名：');
      if (!appearance.length) appearance.push(await prompt.question('外观锁定（例如 发型=齐耳黑发）：'));
      if (!aliases.length) aliases.push(...(await prompt.question('别名（用逗号分隔，可留空）：')).split(/[,，]/u).map((alias) => alias.trim()).filter(Boolean));
    } finally {
      prompt.close();
    }
  }
  if (name === undefined || !appearance.length) throw new CliError('add.character_details_required', '请用 --name 填写姓名，至少提供一个 --appearance 属性=描述。');
  const characterName = text(name, '姓名');
  const lock = new Map<string, string>();
  for (const entry of appearance) {
    const separator = entry.indexOf('=');
    if (separator < 1) throw new CliError('add.invalid_appearance', '外观使用 --appearance 属性=描述，可多次填写。');
    const key = text(entry.slice(0, separator), '外观属性');
    if (lock.has(key)) throw new CliError('add.duplicate_appearance', `外观属性“${key}”已填写。`);
    lock.set(key, text(entry.slice(separator + 1), '外观描述'));
  }
  const characterAliases = aliases.map((alias) => text(alias, '别名'));
  if (characterAliases.includes(characterName) || new Set(characterAliases).size !== characterAliases.length) {
    throw new CliError('add.duplicate_alias', '别名须互不相同，也不能等于姓名。');
  }
  const content = yamlText({ id, name: characterName, aliases: characterAliases, appearanceLock: Object.fromEntries(lock),
    description: options.description === undefined ? undefined : text(options.description, '简介'),
    personality: options.personality === undefined ? undefined : text(options.personality, '性格'), relationships: [] });
  return writeProject(root, async (project) => {
    const duplicate = () => new CliError('add.character_exists', `角色“${id}”已存在。`);
    if (project.characters.has(id)) throw duplicate();
    const path = await projectPath(root, `characters/${id}.yaml`, true);
    await mkdir(join(root, 'characters'), { recursive: true });
    await safeWrite(path, content).catch((error: unknown) => { throw hasErrorCode(error, 'EEXIST') ? duplicate() : error; });
    return path;
  });
}

export interface CardOptions { name: string; description?: string }

export async function addCard(root: string, kind: 'prop' | 'location', id: string, options: CardOptions): Promise<string> {
  validateId(id);
  const [directory, label] = kind === 'prop' ? ['props', '道具'] as const : ['locations', '地点'] as const;
  const name = text(options.name, `${label}名称`);
  const description = options.description === undefined ? undefined : text(options.description, '简介');
  return writeProject(root, async (project) => {
    const duplicate = () => new CliError(`add.${kind}_exists`, `${label}“${id}”已存在。`);
    if (project[directory].has(id)) throw duplicate();
    const path = await projectPath(root, `${directory}/${id}.yaml`, true);
    await mkdir(join(root, directory), { recursive: true });
    await safeWrite(path, yamlText({ id, name, description })).catch((error: unknown) => {
      throw hasErrorCode(error, 'EEXIST') ? duplicate() : error;
    });
    return path;
  });
}

export async function addGlossary(root: string, from: string, to: string): Promise<boolean> {
  const variant = text(from, '原写法');
  const preferred = text(to, '推荐写法');
  if (variant === preferred) throw new CliError('add.same_term', '原写法和推荐写法须不同。');
  await loadConfig(root);
  return withProjectLock(root, async () => {
    const file = await projectPath(root, 'glossary/terms.yaml', true);
    const readTerms = () => readFile(file, 'utf8').catch((error: unknown) => {
      if (hasErrorCode(error, 'ENOENT')) return undefined;
      throw error;
    });
    const raw = await readTerms();
    const project = await loadProject(root);
    if (await readTerms() !== raw) {
      throw new CliError('project.changed_during_write', '词表在操作期间变化。请重新运行命令。');
    }
    const index = project.glossary.findIndex((term) => term.preferred === preferred);
    if (project.glossary[index]?.variants.includes(variant)) return false;
    if (project.glossary.some((term) => term.preferred === variant || term.variants.includes(variant) || term.variants.includes(preferred))) {
      throw new CliError('add.term_conflict', '词条与现有推荐写法或变体冲突。请先核对 glossary/terms.yaml。');
    }

    const doc = yamlDocument(raw ?? 'terms: []\n');
    const list = editableNode(doc, ['terms']);
    const entry = index < 0 ? undefined : editableNode(doc, ['terms', index]);
    const variants = index < 0 ? undefined : editableNode(doc, ['terms', index, 'variants']);
    if (!isSeq(list) || (index >= 0 && (!isMap(entry) || (entry.has('variants') && !isSeq(variants))))) {
      throw new CliError('add.terms_not_editable', '词表须为可直接写入的 YAML 序列。请先展开锚点、别名或标签。');
    }
    if (isSeq(variants)) variants.add(doc.createNode(variant));
    else if (isMap(entry)) entry.set('variants', doc.createNode([variant]));
    else {
      if (!list.items.length) list.flow = false;
      list.add(doc.createNode({ preferred, variants: [variant] }));
    }
    await mkdir(join(root, 'glossary'), { recursive: true });
    await safeWrite(file, renderYaml(doc, raw ?? ''), raw);
    return true;
  });
}

export interface EpisodeOptions { number?: string; title?: string; fromTemplate?: string }

export async function addEpisode(root: string, id: string, options: EpisodeOptions): Promise<string> {
  validateId(id);
  const source = options.fromTemplate === undefined || options.fromTemplate === 'empty' ? undefined
    : join(templateDirectory(options.fromTemplate), 'episodes', 'ep01');
  return writeProject(root, async (project) => {
    const duplicate = () => new CliError('add.episode_exists', `剧集“${id}”已存在。`);
    if (project.episodes.some((episode) => episode.id === id)) throw duplicate();
    const number = options.number === undefined ? (project.episodes.at(-1)?.number ?? 0) + 1 : positiveInteger(options.number, '--number');
    if (!Number.isSafeInteger(number)) throw new CliError('add.invalid_number', '请用 --number 指定一个尚未使用的正整数。');
    if (project.episodes.some((episode) => episode.number === number)) throw new CliError('add.episode_number_exists', `第 ${number} 集已存在。`);
    const target = await projectPath(root, `episodes/${id}`, true);
    const parent = join(root, 'episodes');
    await mkdir(parent, { recursive: true });

    const metadata = source ? await readFile(join(source, 'episode.yaml'), 'utf8') : undefined;
    const record = yamlDocument(metadata ?? yamlText({ id, number, name: '', characters: [], locations: [], props: [] }));
    const title = text(options.title ?? (source ? String(record.get('name')) : '未命名剧集'), '标题');
    if (/[\r\n]/u.test(title)) throw new CliError('add.invalid_title', '标题须写成单行。');
    record.set('id', id);
    record.set('number', number);
    record.set('name', title);
    const heading = `# 第 ${number} 集 · ${title}`;
    const script = source ? (await readFile(join(source, 'script.md'), 'utf8')).replace(/^(\uFEFF?)#[^\r\n]*/u, (_, bom: string) => bom + heading)
      : `${heading}\n\n<!-- 在此填写场景、动作与对白。 -->\n`;
    const files = new Map([
      ['script.md', script],
      ['shots.yaml', source ? await readFile(join(source, 'shots.yaml'), 'utf8') : 'shots: []\n'],
      ['episode.yaml', renderYaml(record, metadata ?? '')],
    ]);
    const staging = await mkdtemp(join(parent, '.changji-episode-'));
    try {
      for (const [file, contents] of files) await safeWrite(join(staging, file), contents);
      await loadEpisode(staging);
      await mkdir(target).catch((error: unknown) => { throw hasErrorCode(error, 'EEXIST') ? duplicate() : error; });
      const created: string[] = [];
      try {
        for (const file of files.keys()) {
          const path = join(target, file);
          await link(join(staging, file), path);
          created.push(path);
        }
      } catch (error) {
        for (const path of created) await unlink(path).catch(() => undefined);
        await rmdir(target).catch(() => undefined);
        throw error;
      }
    } finally {
      for (const file of files.keys()) await unlink(join(staging, file)).catch(() => undefined);
      await rmdir(staging);
    }
    return target;
  });
}

export interface ShotOptions {
  duration: string;
  framing: string;
  scene?: string;
  location?: string;
  character: string[];
  action?: string;
}

async function appendSplitShots(root: string, lastFile: string, shots: readonly { id: string }[]): Promise<void> {
  const directory = posix.dirname(lastFile);
  const last = posix.basename(lastFile);
  const marker = /^(.*~cj-)(\d{8})\.yaml$/u.exec(last);
  const prefix = marker?.[1] ?? (last < 'z~cj-' ? 'z~cj-' : `${last}~cj-`);
  const offset = Number(marker?.[2] ?? 0);
  const created: string[] = [];
  try {
    for (const [index, shot] of shots.entries()) {
      const order = offset + index + 1;
      if (order > 99_999_999 || prefix.length > 214) throw new CliError('add.shot_filename_limit', '无法为独立镜头生成文件名，请缩短最后一个镜头文件名。');
      const file = await projectPath(root, `${directory}/${prefix}${String(order).padStart(8, '0')}.yaml`, true);
      await safeWrite(file, yamlText(shot));
      created.push(file);
    }
  } catch (error) {
    for (const file of created) await unlink(file).catch(() => undefined);
    throw error;
  }
}

export async function addShots(root: string, id: string, count: number, options: ShotOptions): Promise<string[]> {
  const duration = Number(options.duration);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/u.test(options.duration) || !Number.isFinite(duration) || duration <= 0) {
    throw new CliError('add.invalid_duration', '镜头时长应为大于零的秒数。');
  }
  const framing = text(options.framing, '景别');
  const action = text(options.action ?? '待补充镜头动作。', '镜头动作');
  return writeProject(root, async (project) => {
    const episode = requireEpisode(project, id);
    const directory = posix.dirname(episode.source.file);
    const previous = episode.shots.at(-1);
    const scene = options.scene ?? previous?.scene ?? 'main';
    validateId(scene);
    const location = options.location ?? (previous?.scene === scene ? previous?.location || undefined : undefined)
      ?? (episode.locations.length === 1 ? episode.locations[0] : undefined);
    if (location !== undefined && (!project.locations.has(location) || !episode.locations.includes(location))) {
      throw new CliError('add.location_not_declared', `地点“${location}”须有资料卡并列入本集 locations。`);
    }
    if (new Set(options.character).size !== options.character.length) throw new CliError('add.duplicate_character', '镜头角色不能重复。');
    const characters = options.character.map((character) => {
      if (!project.characters.has(character) || !episode.characters.includes(character)) {
        throw new CliError('add.character_not_declared', `角色“${character}”须有资料卡并列入本集 characters。`);
      }
      return { id: character };
    });
    const used = new Set(episode.shots.map((shot) => shot.id));
    let next = 1n;
    for (const id of used) {
      const match = /^s(\d+)$/u.exec(id);
      if (match?.[1] && BigInt(match[1]) >= next) next = BigInt(match[1]) + 1n;
    }
    const shots = Array.from({ length: count }, () => ({
      id: `s${String(next++).padStart(2, '0')}`, duration, framing, scene, location, characters, props: [], action,
    }));
    if (previous && posix.dirname(previous.source.file) !== directory) {
      await appendSplitShots(root, previous.source.file, shots);
    } else {
      const path = await projectPath(root, `${directory}/shots.yaml`, true);
      const raw = await readFile(path, 'utf8').catch((error: unknown) => {
        if (hasErrorCode(error, 'ENOENT')) return undefined;
        throw error;
      });
      const doc = yamlDocument(raw ?? 'shots: []\n');
      const sequence = doc.get('shots', true);
      if (!isMap(doc.contents) || doc.contents.anchor || doc.contents.tag || !isSeq(sequence) || sequence.anchor || sequence.tag) {
        throw new CliError('add.shots_not_editable', '镜头列表须为可直接写入的 YAML 序列。请先展开锚点或别名。');
      }
      if (sequence.items.length === 0) sequence.flow = false;
      for (const shot of shots) sequence.add(doc.createNode(shot, { aliasDuplicateObjects: false }));
      await safeWrite(path, renderYaml(doc, raw ?? ''), raw);
    }
    return shots.map((shot) => shot.id);
  });
}

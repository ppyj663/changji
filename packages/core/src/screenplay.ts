import { createHash } from 'node:crypto';
import {
  castNames, onlyPropTags, personDeclarations, screenplayKey, screenplayName, screenplayProfiles, screenplayProps,
} from './screenplay-entities.js';

type Person = { id: string; name: string };
type Beat = { kind: 'action' | 'prop'; text: string } | { kind: 'dialogue'; text: string; speaker: string };
type DraftShot = { framing?: string; beats: Beat[] };
type DraftScene = { location?: string; cast: Set<string>; shots: DraftShot[]; opening: DraftShot };
type DraftEpisode = { number: number; name: string; lines: string[]; scenes: DraftScene[] };

export interface ImportedShot {
  id: string;
  scene: string;
  location?: string;
  framing: string;
  duration: number;
  characters: { id: string }[];
  props: string[];
  action: string;
  dialogue?: string;
}

export interface ImportedScreenplay {
  title: string;
  characters: (Person & { aliases: string[]; appearanceLock: Record<string, string> })[];
  locations: Person[];
  props: Person[];
  episodes: {
    id: string;
    number: number;
    name: string;
    characters: string[];
    locations: string[];
    props: string[];
    script: string;
    shots: ImportedShot[];
  }[];
}

export class ScreenplayError extends Error {}

const editionNumber = /^第\s*([0-9零〇一二两三四五六七八九十百千]+)\s*[集话](.*)$/u;
const titlePattern = /^(?:剧名|片名|标题|Title)\s*[:：]\s*(.+)$/iu;
const placeLabel = /^地点\s*[:：]\s*(.+)$/u;
const sceneNumber = /^(?:\d+(?:\s*[-–－.]\s*\d+)?[A-Za-z]?|[一二两三四五六七八九十百]+)(?:场|[、.：:](?=\s|[^\d])|\s+|(?=[内外])|$)\s*/u;
const numberedScene = /^(?:场次|场景)\s*[:：]?\s*(?=[\d零〇一二两三四五六七八九十百])|^(?:第\s*[零〇一二两三四五六七八九十百\d]+\s*场|(?:\d+\s*[-–－]\s*)?\d+[A-Za-z]?\s*场)\s*[、.：:]?\s*/u;
const fountainScene = /^\.?(?:INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.|EXT\.|EST\.)\s*/iu;
const sceneTime = '(?:白天|黑夜|清晨|黎明|上午|中午|午后|下午|傍晚|黄昏|午夜|深夜|夜晚|日间|白昼|晨|日|夜)';
const timeAtStart = new RegExp('^' + sceneTime + /(?=$|[\s/／·，,、—–-])[\s/／·，,、—–-]*/u.source, 'u');
const timeAtEnd = new RegExp('(?:' + /[\s/／·，,、—–-]+/u.source
  + '(?:' + sceneTime + '|DAY|NIGHT|MORNING|EVENING|DAWN|DUSK|CONTINUOUS|LATER)|[（(【]'
  + sceneTime + '[）)】])$', 'iu');
const shotHeading = /^(?:【\s*镜头\s*[0-9零〇一二两三四五六七八九十百]*\s*】\s*(?:\d+(?=$|[\s、：:.-])\s*)?|镜头\s*[0-9零〇一二两三四五六七八九十百]*(?=$|[\s、：:.（(—-]|大?[远特]|全景|中景|近景)|第\s*[0-9零〇一二两三四五六七八九十百]+\s*镜头)[、：:.\s—-]*(.*)$/u;
const effectLabels = /^(?:时间|地点|场景|道具|备注|注|说明|动作|画面|镜头|景别|字幕|音效|环境音|音乐|转场|摄影|机位|BGM|SFX)\s*[:：]/iu;
const parenthetical = /^[（(][^）)]*[）)]\s*/u;
const speakerSuffix = /\s*(?:[（(][^）)]*[）)]|\^)\s*$/u;
const transition = /^(?:[A-Z ]+\bTO:|FADE (?:IN|OUT)[.:]?)$/u;
const fountainMetadata = /^(?:Author[s]?|Credit|Source|Draft date|Contact|Copyright|Version|Notes)\s*:/iu;

function episodeNumber(value: string): number {
  if (/^\d+$/u.test(value)) return Number(value);
  const digits = '零一二三四五六七八九';
  const units = new Map([['十', 10], ['百', 100], ['千', 1000]]);
  const normalized = value.replaceAll('两', '二').replaceAll('〇', '零');
  if (!/[十百千]/u.test(normalized)) return Number([...normalized].map((digit) => digits.indexOf(digit)).join(''));
  let total = 0;
  let pending: number | undefined;
  for (const token of normalized) {
    const unit = units.get(token);
    if (unit === undefined) pending = digits.indexOf(token);
    else {
      total += (pending ?? 1) * unit;
      pending = undefined;
    }
  }
  return total + (pending ?? 0);
}

function heading(line: string): string {
  return line.trim().replace(/^(?:#{1,6}\s*|[-*+>]\s+)/u, '').replace(/\s+#+$/u, '')
    .trim().replace(/^(?:\*\*(.+)\*\*|__(.+)__|\*(.+)\*)$/u, '$1$2$3');
}

function locationHeading(line: string): { location?: string } | undefined {
  const bracketed = /^【(?:场次|场景)[：:\s]*(.*?)】\s*(.*)$/u.exec(line);
  const text = bracketed ? [bracketed[1], bracketed[2]].filter(Boolean).join(' ') : line;
  const numbered = numberedScene.test(text) || /^\d+\s*[-–－]\s*\d+[A-Za-z]?(?=$|[：:\s内外])/u.test(text);
  const body = text.replace(numberedScene, '').replace(sceneNumber, '');
  const prefix = /^(?:内\s*[/／]\s*外(?:景)?|外\s*[/／]\s*内(?:景)?|[内外]景|[内外](?=[\s/／·，,、：:—–-]))/u;
  const marker = body.match(fountainScene) ?? body.match(prefix);
  const suffix = /(?:[\s/／·，,、—–-]+|[（(【])[内外](?:景)?[）)】]?$/u;
  const trailing = body.replace(timeAtEnd, '').trim();
  const plain = /^场景\s*[:：]\s*(.+)$/u.exec(text)?.[1];
  if (!marker && !numbered && !bracketed && !plain && !suffix.test(trailing)) return;
  const place = (marker ? body.slice(marker[0].length) : plain ?? trailing.replace(suffix, ''))
    .replace(/^[\s/／·，,、：:—–-]+/u, '').replace(timeAtStart, '').replace(timeAtEnd, '')
    .trim().normalize('NFKC');
  return { location: place || undefined };
}

function labelName(text: string): string {
  return text.trim().replace(/^\*\*(.+)\*\*$/u, '$1').replace(speakerSuffix, '').trim().normalize('NFKC');
}

function dialogueLine(line: string): { speaker: string; text: string } | undefined {
  if (effectLabels.test(line)) return;
  const match = /^\s*(.+?)\s*[:：]\s*(\S.*)$/u.exec(line);
  if (!match) return;
  const label = match[1]!;
  const bold = label.startsWith('**') && !label.endsWith('**') && match[2]!.startsWith('**');
  const speaker = labelName(bold ? label.slice(2) : label);
  const text = bold ? match[2]!.slice(2).trimStart() : match[2]!;
  if (text && screenplayName.test(speaker)) return { speaker, text };
}

function fountainSpeaker(line: string, next: string): string | undefined {
  const name = labelName(line.replace(/^@/u, ''));
  if (!screenplayName.test(name) || !next || locationHeading(next) || shotHeading.test(next)
    || editionNumber.test(next) || dialogueLine(next) || /^[△▲]|^(?:TO:|CUT TO:)/iu.test(next)) return;
  if (line.startsWith('@') || (/[A-Z]/u.test(name) && name === name.toUpperCase())) return name;
}

function newScene(location?: string): DraftScene {
  return { location, cast: new Set(), shots: [], opening: { beats: [] } };
}

function sceneShots({ opening, shots }: DraftScene): DraftShot[] {
  if (shots.length > 0) return opening.beats.length ? [opening, ...shots] : shots;
  const groups: DraftShot[] = [];
  let beats: Beat[] = [];
  let size = 0;
  for (const beat of opening.beats) {
    if (beats.length >= 5 || (size >= 80 && beat.kind === 'action')) {
      groups.push({ beats });
      beats = [];
      size = 0;
    }
    beats.push(beat);
    size += beat.text.length;
  }
  if (beats.length) groups.push({ beats });
  return groups.length ? groups : [opening];
}

function registered(index: Map<string, Person>, name: string, prefix: string): Person {
  const key = screenplayKey(name);
  const existing = index.get(key);
  if (existing) return existing;
  const id = prefix + '-' + createHash('sha256').update(key).digest('hex').slice(0, 16);
  const person = { name, id };
  index.set(key, person);
  return person;
}

const numberId = (number: number) => String(number).padStart(2, '0');

function mentionsName(action: string, name: string): boolean {
  if (!/^[a-z]/u.test(name)) return action.includes(name);
  const escaped = name.replace(/[.*+?^$\x7b\x7d()|[\]\\]/gu, '\\$&');
  return new RegExp(`(?<![a-z0-9_])${escaped}(?![a-z0-9_])`, 'u').test(action);
}

export function parseScreenplay(source: string, fallbackTitle: string, titleOverride?: string): ImportedScreenplay {
  const lines = source.replace(/^\uFEFF/u, '').split(/\r\n?|\n/u);
  const scan = lines.map(heading);
  const identities = screenplayProfiles(scan);
  const propNames = screenplayProps(scan);
  const hasEpisodes = scan.some((line) => editionNumber.test(line.normalize('NFKC')));
  const episodes: DraftEpisode[] = [];
  const numbers = new Set<number>();
  const characters = new Map<string, Person>();
  const locations = new Map<string, Person>();
  const props = new Map<string, Person>();
  const preface: string[] = [];
  let title = '';
  let episode: DraftEpisode | undefined;
  let scene: DraftScene | undefined;
  let shot: DraftShot | undefined;
  let fountain: { speaker: string; parts: string[] } | undefined;
  let hasText = false;

  const personFor = (name: string) => registered(characters, identities.resolve(name)?.name ?? name, 'character');
  for (const { name } of identities.profiles.values()) personFor(name);

  const openEpisode = (number: number, name: string, start: string[] = []) => {
    if (!Number.isSafeInteger(number) || number < 1 || numbers.has(number)) {
      throw new ScreenplayError('剧集编号 ' + number + ' 无效或重复。请为每集填写唯一的正整数编号。');
    }
    numbers.add(number);
    episode = { number, name: name || '第' + number + '集', lines: start, scenes: [] };
    episodes.push(episode);
    scene = undefined;
    shot = undefined;
  };
  const openScene = (location?: string) => {
    scene = newScene(location);
    episode!.scenes.push(scene);
    shot = scene.opening;
    if (location) registered(locations, location, 'location');
    return scene;
  };
  const addDialogue = (speaker: string, text: string) => {
    const name = speaker === '旁白' ? speaker : personFor(speaker).name;
    shot!.beats.push({ kind: 'dialogue', speaker: name, text });
    hasText = true;
  };
  const flushDialogue = () => {
    if (fountain?.parts.length) addDialogue(fountain.speaker, fountain.parts.join('\n'));
    fountain = undefined;
  };
  for (const [index, line] of scan.entries()) {
    const raw = lines[index]!;
    const episodeMatch = editionNumber.exec(line.normalize('NFKC'));
    const declaredTitle = titlePattern.exec(line)?.[1]?.trim() ?? /^《(.+)》$/u.exec(line)?.[1]?.trim();
    const declaration = personDeclarations.exec(line);
    const inferredHeading = !episode && /^#\s+\S/u.test(raw) && !locationHeading(line) && !shotHeading.test(line) && !declaration ? line : '';
    if (!episodeMatch && !episode && (declaredTitle || inferredHeading || fountainMetadata.test(line))) {
      title ||= declaredTitle || inferredHeading;
      preface.push(raw);
      continue;
    }
    if (episodeMatch) {
      flushDialogue();
      const name = (editionNumber.exec(line)?.[2] ?? episodeMatch[2]!).replace(/^[\s:：·.、—–-]+/u, '').trim();
      openEpisode(episodeNumber(episodeMatch[1]!), name, episodes.length === 0 ? [...preface] : []);
      episode!.lines.push(raw);
      continue;
    }
    if (!episode) {
      if (hasEpisodes || !line) {
        preface.push(raw);
        continue;
      }
      openEpisode(1, '', [...preface]);
    }
    episode!.lines.push(raw);
    const explicit = shotHeading.exec(line);
    const setting = locationHeading(line);
    const place = placeLabel.exec(line)?.[1]?.trim().normalize('NFKC');
    const dialogue = declaration ? undefined : dialogueLine(line);
    const divider = !line || /^(?:-{3,}|\*{3,}|={3,})$/u.test(line) || transition.test(line);
    if (divider || explicit || setting || place || declaration || dialogue || onlyPropTags.test(line) || /^[△▲]/u.test(line)) flushDialogue();
    if (divider) continue;
    if (setting) {
      openScene(setting.location);
      continue;
    }
    if (place) {
      if (scene && !scene.location) {
        scene.location = place;
        registered(locations, place, 'location');
      } else if (scene?.location !== place) openScene(place);
      continue;
    }
    if (declaration && ['人物小传', '角色设定'].includes(declaration[1]!)) continue;
    const current = scene ?? openScene();
    if (declaration) {
      for (const name of castNames(declaration[2]!)) current.cast.add(personFor(name).name);
    } else if (explicit) {
      const caption = explicit[1]!.trim();
      const framing = /^[（(]?(大远景|大特写|远景|全景|中景|近景|特写)[）)]?[\s、：:—-]*/u.exec(caption);
      const action = framing ? caption.slice(framing[0].length).trim() : caption;
      const kind = onlyPropTags.test(action) ? 'prop' : 'action';
      shot = { framing: framing?.[1], beats: action ? [{ kind, text: action }] : [] };
      current.shots.push(shot);
      hasText ||= kind === 'action' && Boolean(action);
    } else if (dialogue) {
      addDialogue(dialogue.speaker, dialogue.text);
    } else if (onlyPropTags.test(line)) {
      shot!.beats.push({ kind: 'prop', text: line });
    } else if (fountain) {
      fountain.parts.push(line);
    } else {
      const speaker = fountainSpeaker(line, scan[index + 1] ?? '');
      if (speaker) fountain = { speaker, parts: [] };
      else if (!effectLabels.test(line) || /^(?:动作|画面)\s*[:：]/u.test(line)) {
        const action = line.replace(/^[△▲]\s*|^(?:动作|画面)\s*[:：]\s*/u, '').trim();
        if (!action) continue;
        const kind = onlyPropTags.test(action) ? 'prop' : 'action';
        shot!.beats.push({ kind, text: action });
        hasText ||= kind === 'action';
      }
    }
  }
  flushDialogue();
  if (!hasText) throw new ScreenplayError('没有找到可导入的动作或对白。请加入场景正文后重试。');

  const importedEpisodes = episodes.map((draft) => {
    const cast = new Set<string>();
    const places = new Set<string>();
    const script = draft.lines.join('\n').trimEnd() + '\n';
    const episodeProps = new Set(propNames.names(script).map((name) => registered(props, name, 'prop').id));
    const shots: ImportedShot[] = [];
    for (const [index, setting] of draft.scenes.entries()) {
      const location = setting.location && registered(locations, setting.location, 'location').id;
      if (location) places.add(location);
      for (const name of setting.cast) cast.add(personFor(name).id);
      for (const [inScene, take] of sceneShots(setting).entries()) {
        const rawAction = take.beats.filter((beat) => beat.kind === 'action').map(({ text }) => text).join('\n');
        const action = propNames.clean(rawAction);
        const visible = take.beats.filter(({ kind }) => kind !== 'dialogue').map(({ text }) => text).join('\n');
        const shotProps = propNames.names(visible).map((name) => registered(props, name, 'prop').id);
        for (const id of shotProps) episodeProps.add(id);
        const dialogue = take.beats.filter((beat) => beat.kind === 'dialogue');
        const onCamera = new Set<string>();
        for (const { speaker } of dialogue) {
          if (speaker !== '旁白') onCamera.add(personFor(speaker).id);
        }
        const normalizedAction = screenplayKey(action);
        for (const person of characters.values()) {
          const profile = identities.resolve(person.name);
          const labels = [person.name, ...(profile?.aliases.filter((alias) => identities.resolve(alias) === profile) ?? [])];
          if (labels.some((name) => mentionsName(normalizedAction, screenplayKey(name)))) onCamera.add(person.id);
        }
        if (!onCamera.size && inScene === 0) {
          for (const name of setting.cast) onCamera.add(personFor(name).id);
        }
        for (const id of onCamera) cast.add(id);
        const words = dialogue.reduce((sum, { text }) => sum + text.replace(parenthetical, '').length, 0);
        shots.push({
          id: 's' + numberId(shots.length + 1),
          scene: 'scene-' + numberId(index + 1),
          location,
          framing: take.framing ?? '中景',
          duration: Math.max(5, Math.ceil(words / 4) + (action ? 2 : 0)),
          characters: [...onCamera].map((id) => ({ id })),
          props: shotProps,
          action,
          dialogue: dialogue.length ? dialogue.map(({ speaker, text }) => speaker + '：' + text).join('\n') : undefined,
        });
      }
    }
    return {
      id: 'ep' + numberId(draft.number), number: draft.number, name: draft.name,
      characters: [...cast], locations: [...places], props: [...episodeProps], script, shots,
    };
  });
  return {
    title: titleOverride?.trim() || title || fallbackTitle.trim() || '未命名项目',
    characters: [...characters.values()].map((person) => {
      const profile = identities.profiles.get(screenplayKey(person.name));
      return {
        ...person, aliases: profile?.aliases ?? [],
        appearanceLock: { 发型: '待补充', 面部特征: '待补充', ...profile?.appearance },
      };
    }),
    locations: [...locations.values()],
    props: [...props.values()],
    episodes: importedEpisodes,
  };
}

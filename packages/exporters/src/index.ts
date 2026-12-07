import { fieldSource } from '@changji/types';
import type { Character, Episode, Platform, Project, Shot, TimeRange } from '@changji/types';
import { episodeWardrobes, shotsWithWardrobe } from './wardrobe.js';

export { serializeShotList } from './shot-list.js';

export const platformNames: Record<Platform, string> = {
  jimeng: '即梦', kling: '可灵', generic: '通用', xiaoyunque: '小云雀', doubao: '豆包',
};

export type ExportFormat = 'md' | 'json';

export interface PromptRow {
  shotId: string;
  durationSeconds: number;
  framing: string;
  scene: string;
  locationId?: string;
  characterIds: string[];
  propIds: string[];
  storyTime?: TimeRange;
  cameraAngle?: string;
  cutReason?: string;
  prompt: string;
}

export interface PromptPackage {
  version: 1;
  schemaVersion: 1;
  platform: Platform;
  project: string;
  episodes: Array<{ id: string; number: number; name: string; shots: PromptRow[] }>;
}

interface PromptContext {
  shot: Shot;
  cast: string;
  place: string;
  props: string;
  style: string;
}

const templates: Record<Platform, (context: PromptContext) => string> = {
  jimeng: ({ shot, cast, place, props, style }) => [
    `人物一致性锁定：${cast}`, `场景：${place}`, `镜头：${shot.framing}，${shot.duration} 秒`,
    `动作节拍：${shot.action}`, `画面构图：${shot.prompt ?? '以角色动作的视觉重心构图'}`,
    shot.cameraAngle && `视角：${shot.cameraAngle}`, shot.cutReason && `剪辑接点：${shot.cutReason}`,
    `道具：${props}`, `风格参考：${style}`, shot.dialogue && `对白：${shot.dialogue}`,
    '一致性约束：沿用角色的固定外观和当前服装妆容，保持道具状态。',
  ].filter(Boolean).join('\n'),
  kling: ({ shot, cast, place, props, style }) => [
    `主体与外观锁定：${cast}`, `环境与背景：${place}`, `景别与镜头长度：${shot.framing}，${shot.duration} 秒`,
    `镜头内运动：${shot.action}`, shot.prompt && `机位与构图提示：${shot.prompt}`,
    shot.cameraAngle && `摄影机位置：${shot.cameraAngle}`, shot.cutReason && `转场衔接：${shot.cutReason}`,
    `在场道具：${props}`, `光线与质感参考：${style}`, shot.dialogue && `对白节拍：${shot.dialogue}`,
    '连续性要求：保持面部、发型和标记稳定，服装和道具按镜头设定呈现。',
  ].filter(Boolean).join('\n'),
  generic: ({ shot, cast, place, props, style }) => [
    `生成一个 ${shot.duration} 秒的${shot.framing}镜头。`,
    `角色与服化：${cast}`, `地点：${place}`, `可见道具：${props}`,
    `动作：${shot.action}`, shot.dialogue && `对白：${shot.dialogue}`,
    shot.cameraAngle && `机位：${shot.cameraAngle}`, shot.prompt && `构图与细节：${shot.prompt}`,
    shot.cutReason && `与相邻镜头的衔接：${shot.cutReason}`, `视觉风格：${style}`,
    '连续性要求：保持固定外观、当前服装妆容及道具状态一致。',
  ].filter(Boolean).join('\n'),
  xiaoyunque: ({ shot, cast, place, props, style }) => [
    '生成单个分镜片段，保留前后镜头可接续的动作。',
    `角色锚点：${cast}`, `分镜规格：${shot.framing} / ${shot.duration} 秒`, `场景：${place}`,
    `情节动作：${shot.action}`, `道具状态：${props}`, shot.dialogue && `台词：${shot.dialogue}`,
    shot.prompt && `镜头指令：${shot.prompt}`, `整片风格：${style}`,
    shot.cameraAngle && `镜头方位：${shot.cameraAngle}`, shot.cutReason && `分镜接续：${shot.cutReason}`,
  ].filter(Boolean).join('\n'),
  doubao: ({ shot, cast, place, props, style }) => [
    '请按下列约束生成单镜头画面或视频素材。',
    `角色固定设定：${cast}`, `拍摄场景：${place}`, `拍摄规格：景别 ${shot.framing}，时长 ${shot.duration} 秒`,
    `镜头中发生的事：${shot.action}`, `可见道具：${props}`, shot.dialogue && `人物说的话：${shot.dialogue}`,
    `画面要求：${shot.prompt ?? '突出叙事动作，保持背景自然'}`, `整体美术参考：${style}`,
    shot.cameraAngle && `取景角度：${shot.cameraAngle}`, shot.cutReason && `前后镜头衔接：${shot.cutReason}`,
    '输出前核对角色的固定五官、发型及其他外观属性。',
  ].filter(Boolean).join('\n'),
};

export class PromptError extends Error {
  readonly code = 'export.unresolved_reference';
}

function characterPrompt(character: Character, person?: { clothing?: string; makeup?: string }): string {
  const lock = Object.entries(character.appearanceLock).filter(([, value]) => value !== '待补充')
    .map(([attribute, value]) => `${attribute}=${value}`).join('，');
  const wardrobe = [person?.clothing && `服装=${person.clothing}`, person?.makeup && `妆容=${person.makeup}`].filter(Boolean);
  return `${character.name}（${[lock || '固定外观待补', ...wardrobe].join('；')}）`;
}

function ref<T>(entities: ReadonlyMap<string, T>, id: string, shot: Shot, field: string): T {
  const item = entities.get(id);
  if (item === undefined) {
    const source = fieldSource(shot, field);
    throw new PromptError(`${source.file}:${source.line} (${source.field}) 找不到资料卡“${id}”。请补齐资料卡或修正引用后重新导出。`);
  }
  return item;
}

export function createPromptPackage(project: Project, platform: Platform, episodes: readonly Episode[] = project.episodes): PromptPackage {
  const style = project.style?.text.trim() || '保持相邻镜头的光线与质感一致';
  return {
    version: 1, schemaVersion: 1, platform, project: project.config.title,
    episodes: episodes.map((episode) => ({
      id: episode.id, number: episode.number, name: episode.name,
      shots: [...shotsWithWardrobe(episode)].map(({ shot, wardrobe }) => {
        const cast = shot.characters.map((person, index) =>
          characterPrompt(ref(project.characters, person.id, shot, `characters[${index}].id`), wardrobe.get(person.id))).join('；');
        const location = shot.location ? ref(project.locations, shot.location, shot, 'location') : undefined;
        const props = shot.props.map((id, index) => {
          const prop = ref(project.props, id, shot, `props[${index}]`);
          return prop.description ? `${prop.name}（${prop.description}）` : prop.name;
        });
        const place = location
          ? [location.name, location.description].filter(Boolean).join('，')
          : '按当前镜头描述确定环境';
        return {
          shotId: shot.id, durationSeconds: shot.duration, framing: shot.framing,
          scene: shot.scene,
          ...(shot.location ? { locationId: shot.location } : {}),
          characterIds: shot.characters.map((person) => person.id), propIds: [...shot.props],
          ...(shot.storyTime ? { storyTime: { ...shot.storyTime } } : {}),
          ...(shot.cameraAngle !== undefined ? { cameraAngle: shot.cameraAngle } : {}),
          ...(shot.cutReason !== undefined ? { cutReason: shot.cutReason } : {}),
          prompt: templates[platform]({
            shot, cast: cast || '无人出镜', place, props: props.join('；') || '无指定道具', style,
          }),
        };
      }),
    })),
  };
}

function heading(value: string): string {
  return value.replace(/\s+/gu, ' ').replace(/[\\`*_\[\]<>#]/gu, '\\$&');
}

function block(text: string): string {
  const longest = [...text.matchAll(/`+/g)].reduce((length, run) => Math.max(length, run[0].length), 2);
  const fence = '`'.repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}

export function serializePromptPackage(pack: PromptPackage, format: ExportFormat): string {
  if (format === 'json') return JSON.stringify(pack, null, 2) + '\n';
  const sections = [`# ${heading(pack.project)} · ${platformNames[pack.platform]}提示词\n`];
  for (const episode of pack.episodes) {
    sections.push(`## 第 ${episode.number} 集 · ${heading(episode.name)}（${episode.id}）\n`);
    for (const shot of episode.shots) {
      sections.push(`### ${shot.shotId} · ${heading(shot.framing)} · ${shot.durationSeconds} 秒\n\n${block(shot.prompt)}\n`);
    }
  }
  return sections.join('\n');
}

export function serializeCharactersLock(project: Project, format: ExportFormat, episodes?: readonly Episode[]): string {
  const selected = episodes && new Set(episodes.flatMap((episode) => [
    ...episode.characters, ...episode.shots.flatMap((shot) => shot.characters.map((person) => person.id)),
  ]));
  const characters = [...project.characters.values()].filter(({ id }) => !selected || selected.has(id))
    .sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
  const byEpisode = (episodes ?? project.episodes).map((episode) => ({ episode, wardrobe: episodeWardrobes(episode) }));
  const cards = characters.map(({ id, name, aliases, appearanceLock }) => ({
    id, name, aliases, appearanceLock,
    wardrobe: byEpisode.flatMap(({ episode, wardrobe }) => {
      const looks = wardrobe.get(id);
      return looks ? [{ episodeId: episode.id, episodeNumber: episode.number, episodeName: episode.name, looks }] : [];
    }),
  }));
  if (format === 'json') return JSON.stringify({ schemaVersion: 1, project: project.config.title,
    characters: cards,
  }, null, 2) + '\n';
  const sections = [`# ${heading(project.config.title)} · 角色一致性卡\n`];
  for (const { id, name, aliases, appearanceLock, wardrobe } of cards) {
    sections.push(`## ${heading(name)}（${id}）\n`);
    if (aliases.length) sections.push(`别名：${aliases.map(heading).join('、')}\n`);
    const fixed = Object.entries(appearanceLock).map(([key, value]) => `${key}：${value}`).join('\n') || '待补充';
    sections.push(`### 固定外观\n\n${block(name + '\n' + fixed)}\n`);
    for (const { episodeId, episodeNumber, episodeName, looks } of wardrobe) {
      sections.push(`### 第 ${episodeNumber} 集 · ${heading(episodeName)}（${episodeId}）服装与妆容锁定\n`);
      if (!looks.length) sections.push('本集尚无该角色的出镜服化记录。\n');
      for (const { scene, shotIds, clothing, makeup, changeReason } of looks) {
        const text = [name, `场次 ${scene} · 镜头 ${shotIds.join('、')}`,
          `服装：${clothing ?? '待补充'}`, `妆容：${makeup ?? '待补充'}`, changeReason && `变化说明：${changeReason}`];
        sections.push(block(text.filter(Boolean).join('\n')) + '\n');
      }
    }
  }
  return sections.join('\n');
}

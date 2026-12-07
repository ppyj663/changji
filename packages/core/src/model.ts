import { platforms, severities } from '@changji/types';
import type {
  Character, CharacterInShot, Episode, NamedEntity, Platform, ProjectConfig, PropChange,
  RuleSetting, Severity, Shot, Term, TimeRange,
} from '@changji/types';
import type { DataPath, Validation } from './validation.js';

function isSeverity(value: unknown): value is Severity {
  return severities.some((level) => level === value);
}

function isPlatform(value: unknown): value is Platform {
  return platforms.some((platform) => platform === value);
}

export function parseConfig(v: Validation): ProjectConfig {
  const data = v.object(v.data, []);
  if (data.version !== 1) v.problem(['version'], '此项目格式要求 version: 1。', '按文档迁移配置后将 version 设为 1。');
  const rules: Record<string, RuleSetting> = Object.fromEntries(
    Object.entries(data.rules === undefined ? {} : v.object(data.rules, ['rules'])).map(([code, setting]) => {
      if (typeof setting === 'boolean') return [code, { enabled: setting }];
      const options = v.object(setting, ['rules', code]);
      if (options.enabled !== undefined && typeof options.enabled !== 'boolean') {
        v.problem(['rules', code, 'enabled'], '规则开关应为 true 或 false。', '填写 YAML 布尔值。');
      }
      const severity = isSeverity(options.severity) ? options.severity : undefined;
      if (options.severity !== undefined && severity === undefined) {
        v.problem(['rules', code, 'severity'], '未知严重级别。', '从 error、warn、info 中选择。');
      }
      const result: RuleSetting = { enabled: options.enabled !== false, severity };
      if (code === 'shot.framing_jump') {
        const { maxStep, checkReverseAngle } = options;
        if (maxStep !== undefined) {
          if (typeof maxStep === 'number' && Number.isInteger(maxStep) && maxStep >= 0 && maxStep <= 6) result.maxStep = maxStep;
          else v.problem(['rules', code, 'maxStep'], '景别步数应为 0 至 6 的整数。', '例如填写 3，允许相差三档的景别。');
        }
        if (checkReverseAngle !== undefined) {
          if (typeof checkReverseAngle === 'boolean') result.checkReverseAngle = checkReverseAngle;
          else v.problem(['rules', code, 'checkReverseAngle'], '越轴检查开关应为 true 或 false。', '填写 YAML 布尔值。');
        }
      }
      return [code, result];
    }),
  );
  const configured = data.export === undefined ? {} : v.object(data.export, ['export']);
  const exportPlatforms: Platform[] = [];
  if (configured.platforms !== undefined) {
    for (const [index, platform] of v.list(configured.platforms, ['export', 'platforms']).entries()) {
      const path = ['export', 'platforms', index];
      if (!isPlatform(platform)) v.problem(path, '未知导出平台。', `使用 ${platforms.join('、')} 中的平台标识。`);
      else if (exportPlatforms.includes(platform)) v.duplicate(path, platform);
      else exportPlatforms.push(platform);
    }
    if (exportPlatforms.length === 0) v.problem(['export', 'platforms'], '至少需要一个默认平台。', '添加一个平台标识，或省略该字段以使用即梦、可灵和通用模板。');
  }
  return {
    source: v.source([]), version: 1, title: v.string(data.title, ['title']), rules,
    exportPlatforms: configured.platforms === undefined ? ['jimeng', 'kling', 'generic'] : exportPlatforms,
  };
}

function entity(v: Validation, data: Record<string, unknown>): NamedEntity {
  return {
    source: v.source([]), id: v.id(data.id, ['id']), name: v.string(data.name, ['name']),
    description: v.optionalString(data.description, ['description']),
  };
}

export function parseEntity(v: Validation): NamedEntity {
  return entity(v, v.object(v.data, []));
}

export function parseCharacter(v: Validation): Character {
  const data = v.object(v.data, []);
  const base = entity(v, data);
  const aliases = v.strings(data.aliases, ['aliases']);
  aliases.forEach((alias, index) => {
    if (alias === base.name) v.duplicate(['aliases', index], alias);
  });

  return {
    ...base, aliases,
    appearanceLock: v.stringMap(data.appearanceLock, ['appearanceLock'], true),
    personality: v.optionalString(data.personality, ['personality']),
    relationships: v.list(data.relationships, ['relationships'], true).map((entry, index) => {
      const path = ['relationships', index];
      const relation = v.object(entry, path);
      return {
        character: v.id(relation.character, [...path, 'character']),
        description: v.string(relation.description, [...path, 'description']),
      };
    }),
  };
}

export function parseTerms(v: Validation): Term[] {
  const container = v.object(v.data, []);
  const preferredTerms = new Set<string>();
  const variantOwners = new Map<string, string>();

  return v.list(container.terms, ['terms']).map((entry, index) => {
    const path = ['terms', index];
    const data = v.object(entry, path);
    const preferred = v.string(data.preferred, [...path, 'preferred']);
    if (preferred && preferredTerms.has(preferred)) v.duplicate([...path, 'preferred'], preferred);
    preferredTerms.add(preferred);
    const variants = v.strings(data.variants, [...path, 'variants']);
    variants.forEach((variant, variantIndex) => {
      const variantPath = [...path, 'variants', variantIndex];
      if (variant === preferred) v.duplicate(variantPath, variant);
      const owner = variantOwners.get(variant);
      if (owner !== undefined && owner !== preferred) {
        v.problem(variantPath, `“${variant}”已要求替换为“${owner}”。`, '给每个写法保留一项替换规则。');
      }
      variantOwners.set(variant, preferred);
    });
    return { source: v.source(path), preferred, variants };
  });
}

function timeRange(v: Validation, data: Record<string, unknown>, path: DataPath): TimeRange {
  return { start: v.finite(data.start, [...path, 'start']), end: v.finite(data.end, [...path, 'end']) };
}

export function parseEpisode(v: Validation): Episode {
  const data = v.object(v.data, []);
  const timeline = data.timeline === undefined ? undefined : v.object(data.timeline, ['timeline']);
  return {
    ...entity(v, data),
    number: v.positive(data.number, ['number'], true),
    characters: v.strings(data.characters, ['characters'], true),
    locations: v.strings(data.locations, ['locations'], true),
    props: v.strings(data.props, ['props'], true),
    timeline: timeline === undefined ? undefined : {
      ...timeRange(v, timeline, ['timeline']),
      track: timeline.track === undefined ? 'main' : v.id(timeline.track, ['timeline', 'track']),
    },
    targetDuration: data.targetDuration === undefined ? undefined : v.positive(data.targetDuration, ['targetDuration']),
    shots: [],
  };
}

function shotCharacter(v: Validation, entry: unknown, path: DataPath): CharacterInShot {
  const data = v.object(entry, path);
  return {
    source: v.source(path),
    id: v.id(data.id, [...path, 'id']),
    name: v.optionalString(data.name, [...path, 'name']),
    appearance: v.stringMap(data.appearance, [...path, 'appearance']),
    clothing: v.optionalString(data.clothing, [...path, 'clothing']),
    makeup: v.optionalString(data.makeup, [...path, 'makeup']),
    changeReason: v.optionalString(data.changeReason, [...path, 'changeReason']),
  };
}

function propChange(v: Validation, entry: unknown, path: DataPath): PropChange {
  const data = v.object(entry, path);
  if (data.action !== 'enter' && data.action !== 'exit') {
    v.problem([...path, 'action'], '未知道具进出动作。', '出现用 enter，离开用 exit。');
  }
  return {
    source: v.source(path),
    prop: v.id(data.prop, [...path, 'prop']),
    action: data.action === 'exit' ? 'exit' : 'enter',
    reason: v.string(data.reason, [...path, 'reason']),
  };
}

function unique<T>(v: Validation, values: T[], path: DataPath, key: (item: T) => string, field: string): T[] {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    const id = key(value);
    if (id && seen.has(id)) v.duplicate([...path, index, field], id);
    seen.add(id);
  });
  return values;
}

function shot(v: Validation, entry: unknown, path: DataPath): Shot {
  const data = v.object(entry, path);
  const charactersPath = [...path, 'characters'];
  const changesPath = [...path, 'propChanges'];
  const timePath = [...path, 'storyTime'];
  return {
    source: v.source(path),
    id: v.id(data.id, [...path, 'id']),
    duration: v.positive(data.duration, [...path, 'duration']),
    framing: v.string(data.framing, [...path, 'framing']),
    cameraAngle: v.optionalString(data.cameraAngle, [...path, 'cameraAngle']),
    cutReason: v.optionalString(data.cutReason, [...path, 'cutReason']),
    scene: data.scene === undefined ? 'main' : v.id(data.scene, [...path, 'scene']),
    location: data.location === undefined ? undefined : data.location === null ? ''
      : typeof data.location === 'string' ? data.location.trim() : v.string(data.location, [...path, 'location']),
    storyTime: data.storyTime === undefined ? undefined : timeRange(v, v.object(data.storyTime, timePath), timePath),
    characters: unique(v, v.list(data.characters, charactersPath, true)
      .map((item, index) => shotCharacter(v, item, [...charactersPath, index])), charactersPath, (item) => item.id, 'id'),
    props: v.strings(data.props, [...path, 'props'], true),
    propChanges: unique(v, v.list(data.propChanges, changesPath, true)
      .map((item, index) => propChange(v, item, [...changesPath, index])), changesPath, (item) => item.prop, 'prop'),
    action: data.action === undefined || data.action === null ? ''
      : typeof data.action === 'string' ? data.action.trim() : v.string(data.action, [...path, 'action']),
    dialogue: v.optionalString(data.dialogue, [...path, 'dialogue']),
    prompt: v.optionalString(data.prompt, [...path, 'prompt']),
  };
}

export function parseShot(v: Validation): Shot {
  return shot(v, v.data, []);
}

export function parseShots(v: Validation): Shot[] {
  const path = ['shots'];
  return v.list(v.object(v.data, []).shots, path).map((entry, index) => shot(v, entry, [...path, index]));
}

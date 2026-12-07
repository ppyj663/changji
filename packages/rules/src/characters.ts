import { fieldSource } from '@changji/types';
import type { Rule } from '@changji/types';
import { characterLabel } from './character-labels.js';

function appearanceValue(text: string): string {
  return text.normalize('NFKC').replace(/\s+/gu, ' ').toLowerCase();
}

export function appearanceValuesMatch(left: string, right: string): boolean {
  return appearanceValue(left) === appearanceValue(right);
}

export function appearanceValueIsKnown(value: string): boolean {
  return value !== '待补充';
}

export const appearanceDrift: Rule = {
  code: 'character.appearance_drift',
  description: '镜头中的固定外观属性与角色卡或同角色的早期镜头描述冲突。',
  severity: 'error',
  suggestion: '统一 appearanceLock 和镜头 appearance 的属性名与描述。临时服装和妆容写入各自的字段。',
  check(project, report) {
    const known = new Map([...project.characters].map(([id, character]) =>
      [id, new Map(Object.entries(character.appearanceLock).filter(([, value]) => appearanceValueIsKnown(value)))]));

    for (const episode of project.episodes) {
      for (const shot of episode.shots) {
        for (const appearance of shot.characters) {
          const character = project.characters.get(appearance.id);
          const expected = known.get(appearance.id);
          if (!character || !expected) continue;

          for (const [key, value] of Object.entries(appearance.appearance)) {
            const baseline = expected.get(key);
            if (baseline === undefined) expected.set(key, value);
            else if (!appearanceValuesMatch(value, baseline)) {
              report(fieldSource(appearance, `appearance[${JSON.stringify(key)}]`),
                `“${character.name}”的${key}记作“${value}”，已记录为“${baseline}”。`);
            }
          }
        }
      }
    }
  },
};

export const nameInconsistency: Rule = {
  code: 'character.name_inconsistency',
  description: '同一个名字指向多位角色，或镜头中的角色标注用了不同名字或未登记别名。',
  severity: 'warn',
  suggestion: '使用角色卡中的正式姓名或已登记别名，并在各镜头保持同一种标注。为不同角色分配不同的姓名和别名。',
  check(project, report) {
    const nameOwners = new Map<string, string>();
    const labels = new Map<string, Set<string>>();
    for (const character of project.characters.values()) {
      const names = [{ name: character.name, field: 'name' },
        ...character.aliases.map((name, index) => ({ name, field: `aliases[${index}]` }))];
      for (const item of names) {
        const normalized = characterLabel(item.name);
        const owner = nameOwners.get(normalized);
        if (owner && owner !== character.id) {
          report(fieldSource(character, item.field), `名字“${item.name}”已用于角色 ${owner}。`);
        } else {
          nameOwners.set(normalized, character.id);
        }
      }
    }

    for (const { shots } of project.episodes) {
      for (const shot of shots) {
        for (const { id, name } of shot.characters) {
          const card = project.characters.get(id);
          if (!card || name === undefined) continue;
          const label = name.normalize();
          if (![card.name, ...card.aliases].some((value) => value.normalize() === label)) continue;
          const used = labels.get(id) ?? new Set<string>();
          used.add(label);
          labels.set(id, used);
        }
      }
    }
    for (const episode of project.episodes) {
      for (const shot of episode.shots) {
        for (const appearance of shot.characters) {
          const character = project.characters.get(appearance.id);
          if (!character || appearance.name === undefined) continue;

          const label = appearance.name.normalize();
          if (![character.name, ...character.aliases].some((name) => name.normalize() === label)) {
            report(fieldSource(appearance, 'name'), `“${appearance.name}”未登记为角色“${character.name}”的姓名或别名。`);
          } else if (label !== character.name.normalize() && (labels.get(appearance.id)?.size ?? 0) > 1) {
            report(fieldSource(appearance, 'name'), `角色“${character.name}”在镜头卡有多种标注，此处写成“${appearance.name}”。`);
          }
        }
      }
    }
  },
};

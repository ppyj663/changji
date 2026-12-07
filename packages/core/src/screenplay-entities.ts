export const screenplayName = /^[\p{L}][\p{L}\p{N}_·・ .'-]{0,39}$/u;
export const personDeclarations = /^(出场(?:人物|角色)?|人物小传|角色设定|人物|角色)\s*[：:]\s*(.+)$/u;
export const screenplayKey = (name: string): string => name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();

interface Profile {
  name: string;
  aliases: string[];
  appearance: Record<string, string>;
}

function declarationParts(value: string): string[] {
  return value.normalize('NFKC').split(/[,、;/|](?![^()]*\))/u).map((part) => part.trim());
}

export function castNames(value: string): string[] {
  return declarationParts(value).map((part) => part.replace(/\s*\([^()]*\)\s*$/u, '').trim())
    .flatMap((name) => /^(?:\p{Script=Han}+\s+)+\p{Script=Han}+$/u.test(name) ? name.split(/\s+/u) : [name])
    .filter((name) => screenplayName.test(name) && name !== '旁白');
}

const appearanceKeys = '发型|发色|面部特征|五官|体型|身高|肤色|标记';

export function screenplayProfiles(lines: readonly string[]) {
  const profiles = new Map<string, Profile>();
  const owners = new Map<string, Set<string>>();
  for (const line of lines) {
    const declaration = personDeclarations.exec(line);
    if (!declaration) continue;
    for (const part of declarationParts(declaration[2]!)) {
      const match = /^(.+?)\s*\(([^()]*)\)$/u.exec(part);
      if (!match && !['人物小传', '角色设定'].includes(declaration[1]!)) continue;
      const name = (match?.[1] ?? part).trim();
      if (!screenplayName.test(name) || name === '旁白') continue;
      const key = screenplayKey(name);
      const profile = profiles.get(key) ?? { name, aliases: [], appearance: {} };
      profiles.set(key, profile);
      for (const detail of (match?.[2] ?? '').split(/[;]/u)) {
        const aliases = /^(?:别名|又名|也叫|昵称|英文名|代号)\s*:?\s*(.+)$/u.exec(detail.trim())?.[1];
        if (aliases) {
          for (const alias of aliases.split(/[,、/|]/u).map((item) => item.trim())) {
            if (!screenplayName.test(alias) || alias === '旁白' || screenplayKey(alias) === key) continue;
            if (!profile.aliases.some((value) => screenplayKey(value) === screenplayKey(alias))) profile.aliases.push(alias);
            const set = owners.get(screenplayKey(alias)) ?? new Set<string>();
            set.add(key);
            owners.set(screenplayKey(alias), set);
          }
          continue;
        }
        const description = detail.trim().replace(/^外观\s*:\s*/u, '');
        const attributes = new RegExp(`(?:^|[,、])\\s*(${appearanceKeys})\\s*:\\s*([^,、]+)`, 'gu');
        for (const [, attribute, value] of description.matchAll(attributes)) {
          if (value?.trim()) profile.appearance[attribute!] ??= value.trim();
        }
        const hair = /^(?:留着|一头)?((?:齐耳|齐肩|及腰)?(?:乌黑|黑色|灰白|花白|棕色)?(?:短发|长发|直发|卷发|马尾|寸头))$/u.exec(description)?.[1];
        if (hair) profile.appearance['发型'] ??= hair;
      }
    }
  }
  const aliases = new Map<string, Profile>();
  for (const [label, matches] of owners) {
    if (matches.size === 1 && !profiles.has(label)) aliases.set(label, profiles.get(matches.values().next().value!)!);
  }
  return { profiles, resolve: (name: string) => profiles.get(screenplayKey(name)) ?? aliases.get(screenplayKey(name)) };
}

const commonProps = [
  '钥匙', '手机', '手电筒', '对讲机', '录音笔', '工牌', '日期章', '登记本', '回执袋', '雨伞', '纸杯', '信封', 'U盘',
];
const propTag = /【道具\s*[:：]\s*([^】]+)】/gu;
export const onlyPropTags = /^(?:\s*【道具\s*[:：]\s*[^】]+】)+\s*$/u;
const propName = (value: string): string => value.normalize('NFKC').trim();

export function screenplayProps(lines: readonly string[]) {
  const declared = new Map<string, string>();
  for (const line of lines) {
    for (const [, raw] of line.matchAll(propTag)) {
      const name = propName(raw!);
      if (name) declared.set(screenplayKey(name), name);
    }
  }
  const terms = new Map(declared);
  for (const name of commonProps) {
    const key = screenplayKey(name);
    if (terms.has(key)) continue;
    const matches = [...declared].filter(([label]) => label.endsWith(key));
    if (matches.length <= 1) terms.set(key, matches[0]?.[1] ?? name);
  }
  const labels = [...terms.keys()].sort((left, right) => right.length - left.length);
  const pattern = new RegExp(labels.map((label) => label.replace(/[.*+?^$\x7b\x7d()|[\]\\]/gu, '\\$&')).join('|'), 'gu');
  return {
    names(text: string): string[] {
      const result = new Set<string>();
      const prose = text.replaceAll(propTag, (_, raw: string) => {
        const name = declared.get(screenplayKey(raw));
        if (name) result.add(name);
        return ' ';
      });
      for (const [label] of screenplayKey(prose).matchAll(pattern)) result.add(terms.get(label)!);
      return [...result];
    },
    clean: (text: string) => text.replaceAll(propTag, (_, raw: string) => raw.trim()),
  };
}

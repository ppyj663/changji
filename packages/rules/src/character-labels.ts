import type { Character } from '@changji/types';

export function characterLabel(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function characterLabelIndex(characters: Iterable<Character>): ReadonlyMap<string, ReadonlySet<Character>> {
  const labels = new Map<string, Set<Character>>();
  for (const character of characters) {
    for (const value of [character.id, character.name, ...character.aliases]) {
      const label = characterLabel(value);
      const owners = labels.get(label) ?? new Set<Character>();
      owners.add(character);
      labels.set(label, owners);
    }
  }
  return labels;
}

export function uniqueCharacter(labels: ReturnType<typeof characterLabelIndex>, value: string): Character | undefined {
  const owners = labels.get(characterLabel(value));
  if (owners?.size === 1) return owners.values().next().value;
}

export function speakerLabel(line: string) {
  return /^(\s*)([\p{L}\p{N}_-][\p{L}\p{M}\p{N}_ ·・.'’-]{0,39}?)(\s*[:：])/u.exec(line);
}

export const orphanSpeakerMessage = (shot: string, label: string): string =>
  `镜头 ${shot} 的说话人“${label}”不在本镜头或本集角色清单中。`;

export function allowedSpeakers(characters: ReadonlyMap<string, Character>, ids: Iterable<string>): Set<string> {
  const allowed = new Set(['旁白']);
  for (const id of ids) {
    allowed.add(id);
    const card = characters.get(id);
    if (card) for (const label of [card.name, ...card.aliases]) allowed.add(label.normalize('NFKC'));
  }
  return allowed;
}

import type { CharacterInShot, Episode, Shot } from '@changji/types';

type Wardrobe = Pick<CharacterInShot, 'clothing' | 'makeup'>;

export function* shotsWithWardrobe(episode: Episode): IterableIterator<{ shot: Shot; wardrobe: ReadonlyMap<string, Wardrobe> }> {
  const previous = new Map<string, Wardrobe>();
  let scene: string | undefined;
  for (const shot of episode.shots) {
    if (scene !== shot.scene) previous.clear();
    scene = shot.scene;
    const wardrobe = new Map<string, Wardrobe>();
    for (const { id, clothing, makeup } of shot.characters) {
      const last = previous.get(id);
      const current = { clothing: clothing ?? last?.clothing, makeup: makeup ?? last?.makeup };
      wardrobe.set(id, current);
      previous.set(id, current);
    }
    yield { shot, wardrobe };
  }
}

interface WardrobeRow extends Wardrobe {
  scene: string;
  shotIds: string[];
  changeReason?: string;
}

export function episodeWardrobes(episode: Episode): ReadonlyMap<string, WardrobeRow[]> {
  const result = new Map(episode.characters.map((id) => [id, [] as WardrobeRow[]]));
  let previousScene: string | undefined;
  const open = new Map<string, WardrobeRow>();
  for (const { shot, wardrobe } of shotsWithWardrobe(episode)) {
    if (shot.scene !== previousScene) open.clear();
    previousScene = shot.scene;
    for (const { id, changeReason } of shot.characters) {
      const { clothing, makeup } = wardrobe.get(id)!;
      const last = open.get(id);
      if (last && last.clothing === clothing && last.makeup === makeup && !changeReason) {
        last.shotIds.push(shot.id);
      } else {
        const row = { scene: shot.scene, shotIds: [shot.id], clothing, makeup, changeReason };
        const rows = result.get(id) ?? [];
        rows.push(row);
        result.set(id, rows);
        open.set(id, row);
      }
    }
  }
  return result;
}

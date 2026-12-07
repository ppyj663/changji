import type { Shot } from '@changji/types';

export function* sceneGroups(shots: readonly Shot[]): IterableIterator<Shot[]> {
  for (let start = 0; start < shots.length;) {
    let end = start + 1;
    while (end < shots.length && shots[end]?.scene === shots[start]?.scene) end++;
    yield shots.slice(start, end);
    start = end;
  }
}

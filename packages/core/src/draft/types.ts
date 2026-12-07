import type { Character, Episode, Location, Prop, Shot, Term } from '@changji/types';

type Card<T> = Omit<T, 'source'>;
export type DraftShot = Omit<Card<Shot>, 'characters' | 'propChanges' | 'location' | 'dialogue'> & {
  characters: Array<Card<Shot['characters'][number]>>;
  location: string;
  dialogue: string;
};
export type DraftEpisode = Omit<Card<Episode>, 'script' | 'shots'> & {
  script: string;
  shots: DraftShot[];
};
export interface DraftProject {
  title: string;
  bible: { synopsis: string; world: string; style: string };
  characters: Array<Card<Character>>;
  locations: Array<Card<Location>>;
  props: Array<Card<Prop>>;
  terms: Array<Card<Term>>;
  episodes: DraftEpisode[];
}

export type Role = 'lead' | 'foil' | 'ally';
export type Place = 'main' | 'side' | 'outside';
export type ObjectId = 'key' | 'trace';

export interface BeatShot {
  speaker: Role;
  others: Role[];
  action: string;
  line: string;
}

export function shot(speaker: Role, action: string, line: string, ...others: Role[]): BeatShot {
  return { speaker, others, action, line };
}

export interface Beat {
  title: string;
  summary: string;
  hook: string;
  location: Place;
  props: ObjectId[];
  shots: [BeatShot, BeatShot, BeatShot, BeatShot];
}

type Details = [name: string, description: string];
export interface StorySetting {
  titles: string[];
  logline: string;
  theme: string;
  world: string;
  parts: Record<Role, { occupation: string; arc: string; clothing: string }>;
  places: Record<Place, Details>;
  objects: Record<ObjectId, Details>;
  term: [name: string, description: string, variants: string[]];
}

export interface Premise {
  idea: string;
  event: string;
  subject?: string;
  place?: string;
  namedLead?: string;
  namedFoil?: string;
}

export interface StoryContext extends Premise, Record<Role, string> {
  main: string;
  side: string;
  outside: string;
  key: string;
  trace: string;
}

export interface StoryPattern {
  setting(premise: Premise): StorySetting;
  beats(context: StoryContext): Beat[];
}

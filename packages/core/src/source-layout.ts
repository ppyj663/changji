import { extname } from 'node:path';

export const sourceLayout = {
  config: 'changji.yaml',
  glossary: 'glossary/terms.yaml',
  bible: 'bible',
  cards: { characters: 'characters', locations: 'locations', props: 'props' },
  episodes: 'episodes',
  episode: { metadata: 'episode.yaml', script: 'script.md', shotList: 'shots.yaml', shotDirectory: 'shots' },
} as const;

export function isYamlSource(name: string): boolean {
  const extension = extname(name).toLowerCase();
  return extension === '.yaml' || extension === '.yml';
}

export function isMarkdownSource(name: string): boolean {
  return extname(name).toLowerCase() === '.md';
}

export function isCardSource(name: string): boolean {
  return isYamlSource(name) || isMarkdownSource(name);
}

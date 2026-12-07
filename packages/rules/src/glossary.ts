import { fieldSource } from '@changji/types';
import type { Rule, Source, Term } from '@changji/types';

function literal(term: string): string {
  const escaped = term.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
  const left = /^\w/.test(term) ? '(?<!\\w)' : '';
  const right = /\w$/.test(term) ? '(?!\\w)' : '';
  return left + escaped + right;
}

function matcher(terms: Term[]) {
  const variants = new Map<string, string>();
  const preferred = new Set(terms.map((term) => term.preferred));
  for (const term of terms) {
    for (const variant of term.variants) {
      if (!preferred.has(variant)) variants.set(variant, term.preferred);
    }
  }
  if (variants.size === 0) return;
  const words = [...preferred, ...variants.keys()].sort((a, b) => b.length - a.length);
  return { pattern: new RegExp(words.map(literal).join('|'), 'gu'), variants };
}

export function normalizeGlossary(terms: Term[]): (text: string) => string {
  const words = matcher(terms);
  return words ? (text) => text.replace(words.pattern, (word) => words.variants.get(word) ?? word) : (text) => text;
}

export const termInconsistency: Rule = {
  code: 'glossary.term_inconsistency',
  description: '剧本、大纲或镜头文案使用了词表标记应替换的写法。',
  severity: 'warn',
  suggestion: '替换为诊断消息中的推荐词。若写法应保留，调整 glossary/terms.yaml。',
  check(project, report) {
    const words = matcher(project.glossary);
    if (!words) return;
    const scan = (text: string, source: Source) => {
      const seen = new Set<string>();
      for (const match of text.matchAll(words.pattern)) {
        const found = match[0];
        const preferred = words.variants.get(found);
        if (!preferred || (source.field !== undefined && seen.has(found))) continue;
        seen.add(found);
        const position = source.field === undefined ? { ...source, column: match.index + 1 } : source;
        report(position, `“${found}”应写作“${preferred}”。`);
      }
    };

    const documents = [...project.bible, ...project.episodes.flatMap((episode) => episode.script ? [episode.script] : [])];
    for (const document of documents) {
      document.text.split(/\r?\n/).forEach((line, index) =>
        scan(line, { ...document.source, line: document.source.line + index }));
    }
    for (const episode of project.episodes) {
      for (const shot of episode.shots) {
        for (const field of ['action', 'dialogue', 'prompt'] as const) {
          const text = shot[field];
          if (text !== undefined) scan(text, fieldSource(shot, field));
        }
      }
    }
  },
};

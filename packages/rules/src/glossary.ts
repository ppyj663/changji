import { fieldSource } from '@changji/types';
import type { Rule, Source, Term } from '@changji/types';

const asciiWord = /[\w\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A\uFF3F]/u;

function literal(term: string): string {
  const escaped = term.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
  const left = asciiWord.test(term[0]!) ? `(?<!${asciiWord.source})` : '';
  const right = asciiWord.test(term.at(-1)!) ? `(?!${asciiWord.source})` : '';
  return left + escaped + right;
}

export function glossaryMatches(terms: Term[]) {
  const variants = new Map<string, string>();
  const preferred = new Set(terms.map(({ preferred }) => preferred));
  const owners = new Map<string, Set<string>>();
  for (const term of terms) {
    for (const variant of term.variants) {
      if (!preferred.has(variant)) variants.set(variant, term.preferred);
      const key = variant.normalize('NFKC');
      const matches = owners.get(key) ?? new Set<string>();
      matches.add(term.preferred);
      owners.set(key, matches);
    }
  }
  const protectedKeys = new Set([...preferred].map((word) => word.normalize('NFKC')));
  // 只为词表中已登记的 ASCII 写法补全常见的半角／全角录入差异。
  for (const [key, matches] of owners) {
    if (!/^[\w-]+$/u.test(key) || matches.size !== 1 || protectedKeys.has(key)) continue;
    const fullwidth = key.replace(/[!-~]/gu, (char) => String.fromCharCode(char.charCodeAt(0) + 0xfee0));
    for (const word of [key, fullwidth]) {
      if (!variants.has(word)) variants.set(word, matches.values().next().value!);
    }
  }
  const words = [...preferred, ...variants.keys()].sort((a, b) => b.length - a.length);
  const pattern = variants.size ? new RegExp(words.map(literal).join('|'), 'gu') : undefined;
  return (text: string) => {
    if (!pattern) return [];
    return [...text.matchAll(pattern)].flatMap(({ 0: before, index }) => {
      const after = variants.get(before);
      return after === undefined ? [] : [{ index, before, after }];
    });
  };
}

export const glossaryMessage = (before: string, after: string): string => `“${before}”应写作“${after}”。`;

export function normalizeGlossary(terms: Term[]): (text: string) => string {
  const matches = glossaryMatches(terms);
  return (text) => matches(text).reduceRight((value, { index, before, after }) =>
    value.slice(0, index) + after + value.slice(index + before.length), text);
}

export const termInconsistency: Rule = {
  code: 'glossary.term_inconsistency',
  description: '剧本、大纲或镜头文案使用了词表标记应替换的写法。',
  severity: 'warn',
  suggestion: '替换为诊断消息中的推荐词。若写法应保留，调整 glossary/terms.yaml。',
  check(project, report) {
    const matches = glossaryMatches(project.glossary);
    const scan = (text: string, source: Source) => {
      const seen = new Set<string>();
      for (const { index, before, after } of matches(text)) {
        if (source.field !== undefined && seen.has(before)) continue;
        seen.add(before);
        const position = source.field === undefined ? { ...source, column: index + 1 } : source;
        report(position, glossaryMessage(before, after));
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

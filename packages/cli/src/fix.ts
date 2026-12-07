import { readFile } from 'node:fs/promises';
import { checkProject, loadConfig, loadProject } from '@changji/core';
import {
  allowedSpeakers, appearanceValueIsKnown, appearanceValuesMatch, builtinRules, characterLabelIndex, glossaryMatches, glossaryMessage,
  orphanSpeakerMessage, sceneGroups, speakerLabel, uniqueCharacter,
} from '@changji/rules';
import { fieldSource } from '@changji/types';
import type { Diagnostic, Project, Shot, Source, TextDocument } from '@changji/types';
import { isMap } from 'yaml';
import { CliError, projectPath, safeWrite, withProjectLock } from './files.js';
import { editableNode, editableScalar, renderYaml, yamlDocument } from './yaml-files.js';

interface FixTarget { code: string; source: Source; message?: string }
interface FixEdit extends FixTarget { at: string; before: string; after: string }
interface FileEdit { file: string; path: string; before: string; after: string; changes: FixEdit[] }
type RecordEdit = (target: FixTarget, at: string, before: string, after: string) => boolean;

export function fixKey({ code, source }: FixTarget): string {
  return JSON.stringify([code, source.file, source.field ?? [source.line, source.column]]);
}

export function matchesFix(issue: Diagnostic, candidate: FixTarget): boolean {
  return fixKey(issue) === fixKey(candidate) && (candidate.message === undefined || issue.message === candidate.message);
}

function changed(file: string): never {
  throw new CliError('project.changed_during_write', `文件在操作期间变化：${file}。请重新运行命令。`);
}

function glossaryChange(text: string, source: Source, at: string, matches: ReturnType<typeof glossaryMatches>, record: RecordEdit) {
  return matches(text).reduceRight((value, { index, before, after }) => {
    const position = source.field === undefined ? { ...source, column: index + 1 } : source;
    const target = { code: 'glossary.term_inconsistency', source: position, message: glossaryMessage(before, after) };
    return record(target, at, before, after) ? value.slice(0, index) + after + value.slice(index + before.length) : value;
  }, text);
}

function markdownChanges(document: TextDocument, raw: string, matches: ReturnType<typeof glossaryMatches>, record: RecordEdit) {
  const parts = raw.split(/(\r?\n)/u);
  const start = (document.source.line - 1) * 2;
  if (parts.slice(start).join('').replace(/^\uFEFF/u, '').replaceAll('\r\n', '\n') !== document.text.replaceAll('\r\n', '\n')) {
    changed(document.source.file);
  }
  let fence: string | undefined;
  let htmlComment = false;
  for (let i = start; i < parts.length; i += 2) {
    const original = parts[i] ?? '';
    const bom = original.startsWith('\uFEFF') ? '\uFEFF' : '';
    const line = original.slice(bom.length);
    if (htmlComment || line.includes('<!--')) {
      htmlComment = !line.includes('-->');
      continue;
    }
    const marker = /^\s*(`{3,}|~{3,})(.*)$/u.exec(line);
    if (marker?.[1] && !fence) {
      fence = marker[1];
      continue;
    }
    if (fence) {
      if (marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) fence = undefined;
      continue;
    }
    if (/^(?: {4}|\t)|[`<>\[\]\\]|(?:https?:\/\/|www\.)/u.test(line)) continue;
    const lineNumber = i / 2 + 1;
    parts[i] = bom + glossaryChange(line, { ...document.source, line: lineNumber }, String(lineNumber), matches, record);
  }
  return parts.join('');
}

function locationFixes(project: Project): Map<Shot, string> {
  const fixes = new Map<Shot, string>();
  if (project.config.rules['location.missing']?.enabled === false) return fixes;
  for (const episode of project.episodes) {
    const declared = new Set(episode.locations);
    for (const group of sceneGroups(episode.shots)) {
      const first = group.findIndex((shot) => shot.location !== undefined);
      const location = group[first]?.location;
      if (!location || !declared.has(location) || !project.locations.has(location)) continue;
      if (group.some((shot) => shot.location !== undefined && shot.location !== location)) continue;
      const last = group.map((shot) => shot.location).lastIndexOf(location);
      for (const shot of group.slice(first + 1, last)) {
        if (shot.location === undefined) fixes.set(shot, location);
      }
    }
  }
  return fixes;
}

function shotChanges(
  project: Project, raw: string, shots: readonly Shot[], locations: ReadonlyMap<Shot, string>,
  cast: ReadonlyMap<Shot, readonly string[]>, labels: ReturnType<typeof characterLabelIndex>,
  names: ReadonlySet<string>, record: RecordEdit, matches?: ReturnType<typeof glossaryMatches>,
) {
  const doc = yamlDocument(raw);
  for (const shot of shots) {
    const index = /^shots\[(\d+)\]$/u.exec(shot.source.field ?? '')?.[1];
    const base = index === undefined ? [] : ['shots', Number(index)];
    const shotId = editableScalar(doc, [...base, 'id']);
    if (!shotId || typeof shotId.value !== 'string') continue;
    if (shotId.value.trim() !== shot.id) changed(shot.source.file);
    const replace = (path: (string | number)[], known: string, update: (text: string) => string) => {
      const node = editableScalar(doc, [...base, ...path]);
      if (!node || typeof node.value !== 'string') return;
      const before = node.value;
      if (before.trim() !== known) changed(shot.source.file);
      const after = update(before);
      if (after === before) return;
      node.value = after;
    };
    for (const field of ['action', 'dialogue', 'prompt'] as const) {
      const value = shot[field];
      const repairSpeaker = field === 'dialogue' && project.config.rules['dialogue.orphan_speaker']?.enabled !== false;
      if (value === undefined || (!matches && !repairSpeaker)) continue;
      const source = fieldSource(shot, field);
      const at = `${shot.id}.${field}`;
      replace([field], value, (before) => {
        // 词表先使用诊断看到的原始文本定位。说话人只在说话人标签原样保留时修改。
        const normalized = matches ? glossaryChange(before, source, at, matches, record) : before;
        if (!repairSpeaker) return normalized;
        const ids = new Set([...(cast.get(shot) ?? []), ...shot.characters.map(({ id }) => id)]);
        const allowed = allowedSpeakers(project.characters, ids);
        const original = before.split(/(\r?\n)/u);
        return normalized.split(/(\r?\n)/u).map((line, i) => {
          if (i % 2 !== 0) return line;
          const match = speakerLabel(line);
          if (!match || speakerLabel(original[i] ?? '')?.[0] !== match[0]) return line;
          const label = match[2]!;
          const normalizedLabel = label.normalize('NFKC');
          if (allowed.has(normalizedLabel)) return line;
          const character = uniqueCharacter(labels, label);
          if (!character || !ids.has(character.id) || uniqueCharacter(labels, character.name) !== character) return line;
          const target = { code: 'dialogue.orphan_speaker', source, message: orphanSpeakerMessage(shot.id, normalizedLabel) };
          return record(target, at, label, character.name)
            ? match[1] + character.name + match[3] + line.slice(match[0].length) : line;
        }).join('');
      });
    }
    const location = locations.get(shot);
    if (location !== undefined) {
      const card = editableNode(doc, base);
      if (isMap(card) && !card.has('<<')) {
        if (card.has('location')) changed(shot.source.file);
        if (record({ code: 'location.missing', source: fieldSource(shot, 'location') }, `${shot.id}.location`, '', location)) {
          card.set('location', doc.createNode(location));
        }
      }
    }
    for (const [personIndex, person] of shot.characters.entries()) {
      const character = project.characters.get(person.id);
      const id = editableScalar(doc, [...base, 'characters', personIndex, 'id']);
      if (!character || typeof id?.value !== 'string' || id.value.trim() !== person.id) continue;
      const nameTarget = { code: 'character.name_inconsistency', source: fieldSource(person, 'name') };
      if (person.name !== undefined && names.has(fixKey(nameTarget))
        && uniqueCharacter(labels, person.name) === character && uniqueCharacter(labels, character.name) === character) {
        replace(['characters', personIndex, 'name'], person.name, (text) =>
          record(nameTarget, `${shot.id}.${person.id}.name`, text, character.name) ? character.name : text);
      }
      if (project.config.rules['character.appearance_drift']?.enabled === false) continue;
      const lock = character.appearanceLock;
      for (const [key, before] of Object.entries(person.appearance)) {
        const expected = Object.hasOwn(lock, key) ? lock[key] : undefined;
        if (expected !== undefined && appearanceValueIsKnown(expected) && !appearanceValuesMatch(before, expected)) {
          const field = `appearance[${JSON.stringify(key)}]`;
          const target = { code: 'character.appearance_drift', source: fieldSource(person, field) };
          replace(['characters', personIndex, 'appearance', key], before, (text) =>
            record(target, `${shot.id}.${person.id}.${field}`, text, expected) ? expected : text);
        }
      }
    }
  }
  return doc;
}

export async function planFix(project: Project, diagnostics: readonly Diagnostic[], selected?: Diagnostic): Promise<FileEdit[]> {
  const edits: FileEdit[] = [];
  const codes = new Set(['glossary.term_inconsistency', 'character.appearance_drift', 'dialogue.orphan_speaker',
    'character.name_inconsistency', 'location.missing']);
  const relevant = new Set(diagnostics.filter(({ code }) => codes.has(code)).map(({ source }) => source.file));
  const prepare = async (file: string, transform: (raw: string, record: RecordEdit) => string) => {
    if (!relevant.has(file) || (selected && file !== selected.source.file)) return;
    const path = await projectPath(project.root, file);
    const before = await readFile(path, 'utf8');
    const changes: FixEdit[] = [];
    const after = transform(before, (target, at, previous, next) => {
      if (previous === next || (selected && !matchesFix(selected, target))) return false;
      changes.push({ ...target, at, before: previous, after: next });
      return true;
    });
    if (changes.length) edits.push({ file, path, before, after, changes });
  };
  const matches = project.config.rules['glossary.term_inconsistency']?.enabled === false || !project.glossary.length
    ? undefined : glossaryMatches(project.glossary);
  if (matches && (!selected || selected.code === 'glossary.term_inconsistency')) {
    for (const document of [...project.bible, ...project.episodes.flatMap(({ script }) => script ? [script] : [])]) {
      await prepare(document.source.file, (raw, record) => markdownChanges(document, raw, matches, record));
    }
  }
  const locations = locationFixes(project);
  const names = new Set(diagnostics.filter(({ code }) => code === 'character.name_inconsistency').map(fixKey));
  const labels = characterLabelIndex(project.characters.values());
  const cast = new Map<Shot, readonly string[]>();
  const files = new Map<string, Shot[]>();
  for (const { shots, characters } of project.episodes) {
    for (const shot of shots) {
      cast.set(shot, characters);
      const group = files.get(shot.source.file);
      if (group) group.push(shot);
      else files.set(shot.source.file, [shot]);
    }
  }
  for (const [file, shots] of files) {
    await prepare(file, (raw, record) => {
      const doc = shotChanges(project, raw, shots, locations, cast, labels, names, record, matches);
      return renderYaml(doc, raw);
    });
  }
  return edits;
}

export async function applyFixes(edits: readonly FileEdit[]): Promise<void> {
  for (const { file, path, before } of edits) if (await readFile(path, 'utf8') !== before) changed(file);
  for (const { path, before, after } of edits) await safeWrite(path, after, before);
}

export async function fixProject(root: string, apply: boolean): Promise<void> {
  const run = async () => {
    const project = await loadProject(root);
    const edits = await planFix(project, checkProject(project, builtinRules));
    if (apply) await applyFixes(edits);
    for (const { file, changes } of edits) {
      for (const { at, before, after } of changes) console.log(`${file}:${at} ${JSON.stringify(before)} → ${JSON.stringify(after)}`);
    }
    console.log(edits.length === 0 ? '没有可自动修复的问题。' : apply
      ? `已更新 ${edits.length} 个文件。可用 changji check 复查。`
      : `预览：将更新 ${edits.length} 个文件。确认后运行相同命令并加 --yes。`);
  };
  if (apply) {
    await loadConfig(root);
    await withProjectLock(root, run);
  } else await run();
}

import { readFile } from 'node:fs/promises';
import { loadConfig, loadProject } from '@changji/core';
import { appearanceValuesMatch, normalizeGlossary, sceneGroups } from '@changji/rules';
import type { Project, Shot, TextDocument } from '@changji/types';
import { isMap } from 'yaml';
import { CliError, projectPath, safeWrite, withProjectLock } from './files.js';
import { editableNode, editableScalar, renderYaml, yamlDocument } from './yaml-files.js';

interface FixEdit { at: string; before: string; after: string }
interface FileEdit { file: string; path: string; before: string; after: string; changes: FixEdit[] }

function changed(file: string): never {
  throw new CliError('project.changed_during_write', `文件在操作期间变化：${file}。请重新运行命令。`);
}

function markdownChanges(document: TextDocument, raw: string, normalize: (text: string) => string) {
  const parts = raw.split(/(\r?\n)/u);
  const start = (document.source.line - 1) * 2;
  if (parts.slice(start).join('').replace(/^\uFEFF/u, '').replaceAll('\r\n', '\n') !== document.text.replaceAll('\r\n', '\n')) {
    changed(document.source.file);
  }
  const changes: FixEdit[] = [];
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
    const fixed = normalize(line);
    if (fixed === line) continue;
    parts[i] = bom + fixed;
    changes.push({ at: String(i / 2 + 1), before: line, after: fixed });
  }
  return { after: parts.join(''), changes };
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
  project: Project, raw: string, shots: readonly Shot[], locations: ReadonlyMap<Shot, string>, normalize?: (text: string) => string,
) {
  const doc = yamlDocument(raw);
  const changes: FixEdit[] = [];
  for (const shot of shots) {
    const index = /^shots\[(\d+)\]$/u.exec(shot.source.field ?? '')?.[1];
    const base = index === undefined ? [] : ['shots', Number(index)];
    const shotId = editableScalar(doc, [...base, 'id']);
    if (!shotId || typeof shotId.value !== 'string') continue;
    if (shotId.value.trim() !== shot.id) changed(shot.source.file);
    const replace = (path: (string | number)[], at: string, known: string, update: (text: string) => string) => {
      const node = editableScalar(doc, [...base, ...path]);
      if (!node || typeof node.value !== 'string') return;
      const before = node.value;
      if (before.trim() !== known) changed(shot.source.file);
      const after = update(before);
      if (after === before) return;
      node.value = after;
      changes.push({ at: `${shot.id}.${at}`, before, after });
    };
    if (normalize) {
      for (const field of ['action', 'dialogue', 'prompt'] as const) {
        const value = shot[field];
        if (value !== undefined) replace([field], field, value, normalize);
      }
    }
    const location = locations.get(shot);
    if (location !== undefined) {
      const card = editableNode(doc, base);
      if (isMap(card) && !card.has('<<')) {
        if (card.has('location')) changed(shot.source.file);
        card.set('location', doc.createNode(location));
        changes.push({ at: `${shot.id}.location`, before: '', after: location });
      }
    }
    if (project.config.rules['character.appearance_drift']?.enabled === false) continue;
    for (const [personIndex, person] of shot.characters.entries()) {
      const lock = project.characters.get(person.id)?.appearanceLock;
      const id = editableScalar(doc, [...base, 'characters', personIndex, 'id']);
      if (!lock || typeof id?.value !== 'string' || id.value.trim() !== person.id) continue;
      for (const [key, before] of Object.entries(person.appearance)) {
        const expected = Object.hasOwn(lock, key) ? lock[key] : undefined;
        if (expected !== undefined && !appearanceValuesMatch(before, expected)) {
          replace(['characters', personIndex, 'appearance', key], `${person.id}.appearance[${JSON.stringify(key)}]`, before, () => expected);
        }
      }
    }
  }
  return { after: changes.length ? renderYaml(doc, raw) : raw, changes };
}

async function planFix(project: Project): Promise<FileEdit[]> {
  const edits: FileEdit[] = [];
  const prepare = async (file: string, transform: (raw: string) => { after: string; changes: FixEdit[] }) => {
    const path = await projectPath(project.root, file);
    const before = await readFile(path, 'utf8');
    const { after, changes } = transform(before);
    if (changes.length) edits.push({ file, path, before, after, changes });
  };
  const normalize = project.config.rules['glossary.term_inconsistency']?.enabled === false || !project.glossary.length
    ? undefined : normalizeGlossary(project.glossary);
  if (normalize) {
    for (const document of [...project.bible, ...project.episodes.flatMap(({ script }) => script ? [script] : [])]) {
      await prepare(document.source.file, (raw) => markdownChanges(document, raw, normalize));
    }
  }
  const locations = locationFixes(project);
  const scanAllShots = normalize || project.config.rules['character.appearance_drift']?.enabled !== false;
  const files = new Map<string, Shot[]>();
  for (const { shots } of project.episodes) {
    for (const shot of shots) {
      if (!scanAllShots && !locations.has(shot)) continue;
      const group = files.get(shot.source.file);
      if (group) group.push(shot);
      else files.set(shot.source.file, [shot]);
    }
  }
  for (const [file, shots] of files) await prepare(file, (raw) => shotChanges(project, raw, shots, locations, normalize));
  return edits;
}

export async function fixProject(root: string, apply: boolean): Promise<void> {
  const run = async () => {
    const edits = await planFix(await loadProject(root));
    if (apply) {
      for (const { file, path, before } of edits) if (await readFile(path, 'utf8') !== before) changed(file);
      for (const { path, before, after } of edits) await safeWrite(path, after, before);
    }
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

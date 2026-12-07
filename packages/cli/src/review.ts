import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { checkProject, loadProject, ProjectError } from '@changji/core';
import { builtinRules } from '@changji/rules';
import type { Diagnostic, Episode, Project, Shot } from '@changji/types';
import { diagnosticLocation } from './check.js';
import { CliError, hasErrorCode, projectPath, safeWrite, withProjectLock } from './files.js';
import { applyFixes, fixKey, matchesFix, planFix } from './fix.js';

const stateFile = '.changji/review-state.json';
interface ReviewOptions { once?: boolean; json?: boolean }
interface Context {
  episode?: { id: string; name: string };
  shot?: { id: string; scene: string; framing: string; location?: string; action: string };
  characters: { id: string; name: string; appearance: string; clothing?: string }[];
  excerpt?: string;
}
interface ReviewItem extends Diagnostic {
  id: string;
  context?: Context;
  fixes: { at: string; before: string; after: string }[];
}

async function readState(root: string) {
  const path = await projectPath(root, stateFile, true);
  const raw = await readFile(path, 'utf8').catch((error: unknown) => {
    if (!hasErrorCode(error, 'ENOENT')) throw error;
    return undefined;
  });
  if (raw === undefined) return { path, raw, ignored: new Set<string>() };
  try {
    const state = JSON.parse(raw) as { version?: unknown; ignored?: unknown } | null;
    if (state?.version === 1 && Array.isArray(state.ignored)
      && state.ignored.every((id: unknown) => typeof id === 'string' && /^[\da-f]{64}$/u.test(id))) {
      return { path, raw, ignored: new Set<string>(state.ignored) };
    }
  } catch {
    // 统一提示如何恢复损坏的本地审阅状态。
  }
  throw new CliError('review.invalid_state', `无法读取 ${stateFile}。请修正 JSON，或移走文件后重新审阅。`);
}

function summary(text: string, limit = 100): string {
  const compact = text.replace(/\s+/gu, ' ').trim();
  return compact.length <= limit ? compact : compact.slice(0, limit - 1) + '…';
}

function contextFor(project: Project, episode: Episode | undefined, shot: Shot | undefined, issue: Diagnostic, line?: string): Context {
  const card = [...project.characters.values()].find(({ source }) => source.file === issue.source.file);
  const ids = shot?.characters.map(({ id }) => id) ?? (card ? [card.id] : episode?.characters ?? []);
  return {
    episode: episode && { id: episode.id, name: episode.name },
    shot: shot && {
      id: shot.id, scene: shot.scene, framing: shot.framing,
      location: shot.location ? project.locations.get(shot.location)?.name ?? shot.location : undefined,
      action: summary(shot.action),
    },
    characters: ids.slice(0, 8).map((id) => {
      const character = project.characters.get(id);
      return {
        id, name: character?.name ?? id,
        appearance: summary(Object.entries(character?.appearanceLock ?? {}).map(([key, value]) => `${key}=${value}`).join('、'), 72),
        clothing: shot?.characters.find((person) => person.id === id)?.clothing,
      };
    }),
    excerpt: line && summary(line),
  };
}

async function snapshot(root: string, withFixes = true) {
  let project: Project | undefined;
  let diagnostics: Diagnostic[];
  try {
    project = await loadProject(root);
    diagnostics = checkProject(project, builtinRules);
  } catch (error) {
    if (!(error instanceof ProjectError)) throw error;
    diagnostics = error.diagnostics;
  }
  const { ignored } = await readState(root);
  const fixesByKey = new Map<string, Awaited<ReturnType<typeof planFix>>[number]['changes']>();
  if (project && withFixes) {
    for (const { changes } of await planFix(project, diagnostics)) {
      for (const change of changes) {
        const key = fixKey(change);
        const fixes = fixesByKey.get(key) ?? [];
        fixes.push(change);
        fixesByKey.set(key, fixes);
      }
    }
  }
  const episodes = new Map<string, Episode>();
  const shots = new Map<string, Shot>();
  const documents = new Map((project?.bible ?? []).map((doc) => [doc.source.file, doc]));
  for (const episode of project?.episodes ?? []) {
    episodes.set(episode.source.file, episode);
    if (episode.script) {
      episodes.set(episode.script.source.file, episode);
      documents.set(episode.script.source.file, episode.script);
    }
    for (const shot of episode.shots) {
      episodes.set(shot.source.file, episode);
      shots.set(`${shot.source.file}:${shot.source.field ?? ''}`, shot);
    }
  }
  const lines = new Map([...documents].map(([file, doc]) => [file, doc.text.split(/\r?\n/u)]));
  const items = diagnostics.flatMap((issue): ReviewItem[] => {
    const { file, field, line, column } = issue.source;
    const prefix = /^shots\[\d+\]/u.exec(field ?? '')?.[0] ?? '';
    const episode = episodes.get(file);
    const shot = shots.get(`${file}:${prefix}`);
    const excerpt = lines.get(file)?.[line - (documents.get(file)?.source.line ?? 1)];
    const anchor = shot ? [shot.id, field?.slice(prefix.length)] : field !== undefined ? [field] : [line, column, excerpt];
    const id = createHash('sha256').update(JSON.stringify([issue.code, file, anchor, issue.message])).digest('hex');
    if (ignored.has(id)) return [];
    const fixes = (fixesByKey.get(fixKey(issue)) ?? []).filter((fix) => matchesFix(issue, fix))
      .map(({ at, before, after }) => ({ at, before, after }));
    return [{ ...issue, id, context: project && contextFor(project, episode, shot, issue, excerpt), fixes }];
  });
  return { project, diagnostics, items };
}

function showItem(item: ReviewItem): void {
  console.log(`[${item.code}] ${item.severity} ${diagnosticLocation(item.source)} ${item.message}\n  修复建议：${item.suggestion}`);
  const { episode, shot, characters, excerpt } = item.context ?? {};
  if (episode) console.log(`  剧集：${episode.id} ${episode.name}`);
  if (shot) console.log(`  镜头：${shot.id} · ${shot.scene} · ${shot.framing} · ${shot.location ?? '地点待补'}${shot.action ? ' · ' + shot.action : ''}`);
  if (characters?.length) console.log('  角色：' + characters.map(({ id, name, appearance, clothing }) =>
    [`${name}（${id}）`, appearance, clothing && `服装=${clothing}`].filter(Boolean).join(' ')).join('；'));
  if (excerpt) console.log(`  正文：${excerpt}`);
  for (const { before, after } of item.fixes) console.log(`  安全修复：${JSON.stringify(before)} → ${JSON.stringify(after)}`);
}

async function resolveItem(root: string, item: ReviewItem, accept: boolean): Promise<boolean> {
  return withProjectLock(root, async () => {
    const fresh = await snapshot(root, false);
    const current = fresh.items.find(({ id }) => id === item.id);
    if (!current) return false;
    if (accept) {
      if (!fresh.project) return false;
      const edits = await planFix(fresh.project, fresh.diagnostics, current);
      const fixes = edits.flatMap(({ changes }) => changes.map(({ at, before, after }) => ({ at, before, after })));
      if (!edits.length || JSON.stringify(fixes) !== JSON.stringify(item.fixes)) return false;
      await applyFixes(edits);
    } else {
      const { path, raw, ignored } = await readState(root);
      await mkdir(dirname(path), { recursive: true });
      ignored.add(item.id);
      await safeWrite(path, JSON.stringify({ version: 1, ignored: [...ignored].sort() }, null, 2) + '\n', raw);
    }
    return true;
  });
}

export async function reviewProject(root: string, { once, json }: ReviewOptions): Promise<0 | 1> {
  if (once && json) throw new CliError('review.conflicting_options', '--once 与 --json 请择一使用。');
  let current = await snapshot(root);
  const status = current.project ? 0 : 1;
  if (json) {
    console.log(JSON.stringify(current.items, null, 2));
    return status;
  }
  if (once || !process.stdin.isTTY || !process.stdout.isTTY
    || current.diagnostics.some(({ code }) => code === 'project.not_found')) {
    const items = once ? current.items.slice(0, 1) : current.items;
    for (const item of items) showItem(item);
    if (!items.length) console.log('没有待审阅的问题。');
    return status;
  }
  const input = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  input.on('SIGINT', () => input.close());
  const lines = input[Symbol.asyncIterator]();
  const skipped = new Set<string>();
  try {
    for (;;) {
      const remaining = current.items.filter(({ id }) => !skipped.has(id));
      const item = remaining[0];
      if (!item) {
        console.log(skipped.size ? '本轮审阅结束，跳过的项目下次还会显示。' : '没有待审阅的问题。');
        return status;
      }
      console.log(`\n待审阅 ${remaining.length} 条`);
      showItem(item);
      for (;;) {
        process.stdout.write(`${item.fixes.length ? '[a] 接受安全修复  ' : ''}[s] 跳过  [i] 忽略  [q] 退出 > `);
        const answer = await lines.next();
        if (answer.done || answer.value.trim().toLowerCase() === 'q') return status;
        const action = answer.value.trim().toLowerCase();
        if (action === 's') {
          skipped.add(item.id);
          break;
        }
        if (action === 'i' || (action === 'a' && item.fixes.length)) {
          const accepted = action === 'a';
          const updated = await resolveItem(root, item, accepted);
          console.log(updated ? (accepted ? '已应用安全修复。' : '已保存忽略状态。')
            : '[review.item_changed] 问题或修复建议已变化，已刷新待审阅列表。');
          current = await snapshot(root);
          break;
        }
        console.log('[review.invalid_action] 请输入当前可用的操作键。');
      }
    }
  } finally {
    input.close();
  }
}

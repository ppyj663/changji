import { readdir, readFile, stat } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fieldSource } from '@changji/types';
import type { Diagnostic, Episode, Located, NamedEntity, Project, ProjectConfig, Shot, Source, TextDocument } from '@changji/types';
import { parseCharacter, parseConfig, parseEntity, parseEpisode, parseShot, parseShots, parseTerms } from './model.js';
import { projectFile, Validation } from './validation.js';
import { sortDiagnostics } from './diagnostics.js';
import { isCardSource, isMarkdownSource, isYamlSource, sourceLayout } from './source-layout.js';

const configName = sourceLayout.config;
const projectReaders = new WeakMap<Project, Reader>();

function errorCode(error: unknown): string | undefined {
  return error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : undefined;
}

export class ProjectError extends Error {
  constructor(readonly diagnostics: Diagnostic[]) {
    super('项目文件无法读取或存在格式错误。');
    this.name = 'ProjectError';
  }
}

function frontMatter(raw: string) {
  const lines = raw.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return;
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---');
  if (end === -1) return;
  return { yaml: lines.slice(1, end).join('\n'), body: lines.slice(end + 1).join('\n'), bodyLine: end + 2 };
}

class Reader {
  private readonly diagnostics: Diagnostic[] = [];
  private readonly records = new Map<string, Validation>();

  constructor(readonly root: string) {}

  locate(source: Source): Source {
    if (!source.field) return source;
    const record = this.records.get(source.file);
    if (!record) return source;
    const path = [...source.field.matchAll(/\.?(?:([^.[\]]+)|\[(\d+|"(?:\\.|[^"\\])*")\])/gu)]
      .map(([, key, bracket]) => key ?? (bracket?.startsWith('"') ? JSON.parse(bracket) as string : Number(bracket)));
    return { ...record.source(path), field: source.field };
  }

  issue(code: string, file: string, message: string, suggestion: string, line = 1, field?: string): void {
    this.diagnostics.push({ code, severity: 'error', source: { file: projectFile(file), line, field }, message, suggestion });
  }

  finish(): void {
    if (this.diagnostics.length > 0) {
      throw new ProjectError(sortDiagnostics(this.diagnostics));
    }
  }

  private async raw(file: string, optional: boolean): Promise<string | undefined> {
    try {
      return (await readFile(join(this.root, file), 'utf8')).replace(/^\ufeff/, '');
    } catch (error) {
      const code = errorCode(error);
      if (optional && code === 'ENOENT') return;
      if (file === configName && (code === 'ENOENT' || code === 'ENOTDIR')) {
        this.issue('project.not_found', file, '这里没有场记项目。', '传入包含 changji.yaml 的目录，或先运行 changji init。');
      } else {
        this.issue('project.read_failed', file, `无法读取文件${code ? `（${code}）` : ''}。`, '检查文件是否存在、文件类型是否正确以及读取权限。');
      }
    }
  }

  async directories(path: string): Promise<Dirent[]> {
    try {
      return (await readdir(join(this.root, path), { withFileTypes: true }))
        .filter((entry) => !entry.name.startsWith('.'))
        .sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name));
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') {
        this.issue('project.read_failed', path, '无法读取目录。', '检查路径是否为目录以及读取权限。');
      }
      return [];
    }
  }

  async text(path: string, optional = false): Promise<TextDocument | undefined> {
    const raw = await this.raw(path, optional);
    if (raw === undefined) return;
    const metadata = frontMatter(raw);
    return { text: metadata?.body ?? raw, source: { file: projectFile(path), line: metadata?.bodyLine ?? 1 } };
  }

  async record<T>(path: string, parse: (validation: Validation) => T, optional = false): Promise<T | undefined> {
    let raw = await this.raw(path, optional);
    if (raw === undefined) return;
    let offset = 0;
    if (isMarkdownSource(path)) {
      const metadata = frontMatter(raw);
      if (!metadata) {
        this.issue('project.missing_front_matter', path, 'Markdown 卡片缺少 YAML 前置元数据。', '在文件顶部用两行 --- 包住 YAML 字段。');
        return;
      }
      raw = metadata.yaml;
      offset = 1;
    }

    const issueCount = this.diagnostics.length;
    const file = projectFile(path);
    const validation = new Validation(raw, file, this.diagnostics, offset);
    if (this.diagnostics.length > issueCount) return;
    this.records.set(file, validation);
    return parse(validation);
  }

  unique<T extends Located, K extends string | number>(values: T[], key: (value: T) => K, field: string): Map<K, T> {
    const result = new Map<K, T>();
    for (const value of values) {
      const id = key(value);
      const previous = result.get(id);
      if (previous) {
        const source = this.locate(fieldSource(value, field));
        this.issue('project.duplicate', source.file, `“${id}”与 ${previous.source.file} 中的记录重复。`,
          '使用唯一标识或序号。', source.line, source.field);
      }
      result.set(id, value);
    }
    return result;
  }

  async entities<T extends NamedEntity>(directory: string, parse: (v: Validation) => T): Promise<Map<string, T>> {
    const entries = await this.directories(directory);
    const values = await Promise.all(entries.filter((entry) => entry.isFile() && isCardSource(entry.name))
      .map((entry) => this.record(join(directory, entry.name), parse)));
    return this.unique(values.filter((value) => value !== undefined), (value) => value.id, 'id');
  }
}

async function readEpisode(reader: Reader, directory: string): Promise<Episode | undefined> {
  const { metadata, script: scriptName, shotList, shotDirectory } = sourceLayout.episode;
  const episodePath = join(directory, metadata);
  const episode = await reader.record(episodePath, parseEpisode);
  if (!episode) return;
  const [script, shotsFile, shotEntries] = await Promise.all([
    reader.text(join(directory, scriptName), true),
    reader.record(join(directory, shotList), parseShots, true),
    reader.directories(join(directory, shotDirectory)),
  ]);
  const files = shotEntries.filter((entry) => entry.isFile() && isYamlSource(entry.name));
  let shots: Shot[] = shotsFile ?? [];
  if (files.length > 0 && shotsFile !== undefined) {
    reader.issue('episode.shot_sources_conflict', episodePath, '同一集同时使用了两种镜头存储方式。',
      '保留 shots.yaml 或 shots/ 中的镜头文件。');
  } else if (files.length > 0) {
    const records = await Promise.all(files.map((entry) => reader.record(join(directory, shotDirectory, entry.name), parseShot)));
    shots = records.filter((entry) => entry !== undefined);
  }
  reader.unique(shots, (item) => item.id, 'id');
  return { ...episode, script, shots };
}

export async function loadEpisode(directory: string): Promise<Episode> {
  const reader = new Reader(resolve(directory));
  const episode = await readEpisode(reader, '.');
  reader.finish();
  return episode!;
}

export async function findProjectRoot(start = process.cwd()): Promise<string | undefined> {
  for (let directory = resolve(start); ; directory = dirname(directory)) {
    try {
      await stat(join(directory, configName));
      return directory;
    } catch (error) {
      const code = errorCode(error);
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error;
    }
    if (dirname(directory) === directory) return;
  }
}

export async function loadConfig(path: string): Promise<ProjectConfig> {
  const reader = new Reader(resolve(path));
  const config = await reader.record(configName, parseConfig);
  reader.finish();
  return config!;
}

export async function loadProject(path: string): Promise<Project> {
  const root = resolve(path);
  const config = await loadConfig(root);
  const reader = new Reader(root);
  const [characters, locations, props, glossary, bibleEntries, episodeEntries] = await Promise.all([
    reader.entities(sourceLayout.cards.characters, parseCharacter),
    reader.entities(sourceLayout.cards.locations, parseEntity),
    reader.entities(sourceLayout.cards.props, parseEntity),
    reader.record(sourceLayout.glossary, parseTerms, true),
    reader.directories(sourceLayout.bible),
    reader.directories(sourceLayout.episodes),
  ]);
  const [bible, episodes] = await Promise.all([
    Promise.all(bibleEntries.filter((entry) => entry.isFile() && isMarkdownSource(entry.name))
      .map((entry) => reader.text(join(sourceLayout.bible, entry.name)))),
    Promise.all(episodeEntries.filter((entry) => entry.isDirectory())
      .map((entry) => readEpisode(reader, join(sourceLayout.episodes, entry.name)))),
  ]);
  const orderedEpisodes = episodes.filter((entry) => entry !== undefined).sort((a, b) => a.number - b.number);
  reader.unique(orderedEpisodes, (episode) => episode.id, 'id');
  reader.unique(orderedEpisodes, (episode) => episode.number, 'number');
  reader.finish();

  const documents = bible.filter((entry) => entry !== undefined);
  const project: Project = {
    root, config, characters, locations, props, glossary: glossary ?? [], bible: documents,
    episodes: orderedEpisodes, style: documents.find((page) => basename(page.source.file) === 'style.md'),
  };
  projectReaders.set(project, reader);
  return project;
}

export function locateProjectSource(project: Project, source: Source): Source {
  return projectReaders.get(project)?.locate(source) ?? source;
}

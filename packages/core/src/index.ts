import { fieldSource } from '@changji/types';
import type { Diagnostic, Project, ProjectConfig, ProjectStats, Rule } from '@changji/types';
import { locateProjectSource } from './load.js';
import { sortDiagnostics } from './diagnostics.js';

export { findProjectRoot, loadConfig, loadEpisode, loadProject, ProjectError } from './load.js';
export { sortDiagnostics } from './diagnostics.js';
export { parseScreenplay, ScreenplayError } from './screenplay.js';
export { draftEpisodeRange, DraftError, generateDraft } from './draft/index.js';
export { isCardSource, isMarkdownSource, isYamlSource, sourceLayout } from './source-layout.js';

export function unknownRules(config: ProjectConfig, rules: readonly Rule[]): Diagnostic[] {
  const codes = new Set(rules.map((rule) => rule.code));
  return Object.keys(config.rules).filter((code) => !codes.has(code)).map((code) => ({
    code: 'project.unknown_rule',
    severity: 'error',
    message: `未知规则“${code}”。`,
    source: fieldSource(config, `rules[${JSON.stringify(code)}]`),
    suggestion: '用 changji rules 查看内置规则编号并修正配置。',
  }));
}

export function checkProject(project: Project, rules: readonly Rule[]): Diagnostic[] {
  const diagnostics = unknownRules(project.config, rules);
  const codes = new Set<string>();
  for (const rule of rules) {
    if (codes.has(rule.code)) {
      diagnostics.push({
        code: 'engine.duplicate_rule', severity: 'error', source: project.config.source,
        message: `检查引擎重复注册了规则“${rule.code}”。`, suggestion: '每个规则编号只注册一次。',
      });
      continue;
    }
    codes.add(rule.code);
    const setting = Object.hasOwn(project.config.rules, rule.code) ? project.config.rules[rule.code] : undefined;
    if (setting?.enabled === false) continue;
    rule.check(project, (source, message) => diagnostics.push({
      code: rule.code,
      severity: setting?.severity ?? rule.severity,
      message, source: locateProjectSource(project, source), suggestion: rule.suggestion,
    }));
  }
  return sortDiagnostics(diagnostics);
}

export function getProjectStats(project: Project): ProjectStats {
  let shots = 0;
  let durationSeconds = 0;
  for (const episode of project.episodes) {
    shots += episode.shots.length;
    for (const shot of episode.shots) durationSeconds += shot.duration;
  }
  return {
    episodes: project.episodes.length, characters: project.characters.size, locations: project.locations.size,
    props: project.props.size, shots, durationSeconds,
  };
}

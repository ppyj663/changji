import { checkProject, getProjectStats } from '@changji/core';
import { builtinRules } from '@changji/rules';
import { severities } from '@changji/types';
import type { Project } from '@changji/types';
import { diagnosticLocation, diagnosticSummary } from './check.js';

const seconds = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });
const diagnosticLimit = 10;
const labels = { error: '错误', warn: '警告', info: '提示' };

function markdown(text: string): string {
  return text.replace(/\s+/gu, ' ').replace(/[&<>\\`*_\[\]|#!~]/gu, (symbol) => `&#${symbol.codePointAt(0)};`);
}

export function projectReport(project: Project): string {
  const stats = getProjectStats(project);
  const diagnostics = checkProject(project, builtinRules);
  const { error, warn, info } = diagnosticSummary(diagnostics);
  const recent = severities.flatMap((severity) => diagnostics.filter((item) => item.severity === severity));
  const lines = [
    `# ${markdown(project.config.title)} · 项目报告`, '', '## 概览', '',
    `- ${stats.episodes} 集，${stats.shots} 个镜头，镜头总时长 ${seconds.format(stats.durationSeconds)} 秒`,
    `- ${stats.characters} 个角色，${stats.locations} 个地点，${stats.props} 件道具`,
    `- ${project.bible.length} 份设定，${project.glossary.length} 条推荐用词`, '', '## 角色', '',
  ];
  for (const { id, name, aliases, appearanceLock } of project.characters.values()) {
    const aka = aliases.length ? `，别名 ${aliases.map(markdown).join('、')}` : '';
    lines.push(`- ${markdown(name)}（\`${id}\`${aka}） · ${Object.keys(appearanceLock).length} 项外观锁定`);
  }
  if (!stats.characters) lines.push('暂无角色卡。');
  lines.push('', '## 分集时长', '');
  if (!stats.episodes) lines.push('暂无剧集。');
  else {
    lines.push('| 剧集 | 镜头数 | 实际秒数 | 目标秒数 |', '| --- | ---: | ---: | ---: |');
    for (const episode of project.episodes) {
      const duration = episode.shots.reduce((sum, shot) => sum + shot.duration, 0);
      const target = episode.targetDuration === undefined ? '—' : seconds.format(episode.targetDuration);
      lines.push(`| 第 ${episode.number} 集 · ${markdown(episode.name)}（\`${episode.id}\`） | ${episode.shots.length} | ${seconds.format(duration)} | ${target} |`);
    }
  }
  lines.push('', '## 本次诊断摘要', '', `${error} 个错误，${warn} 个警告，${info} 条提示。`);
  if (recent.length) lines.push('');
  for (const issue of recent.slice(0, diagnosticLimit)) {
    lines.push(`- ${labels[issue.severity]} · \`${issue.code}\` · ${markdown(diagnosticLocation(issue.source))} · ${markdown(issue.message)}`);
  }
  if (recent.length > diagnosticLimit) lines.push('', `另有 ${recent.length - diagnosticLimit} 条诊断。运行 \`changji check\` 查看全部明细。`);
  return lines.join('\n') + '\n';
}

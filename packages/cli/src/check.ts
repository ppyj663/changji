import { checkProject, loadProject, ProjectError, sortDiagnostics } from '@changji/core';
import { builtinRules } from '@changji/rules';
import type { Diagnostic } from '@changji/types';
import { CliError } from './files.js';

export interface CheckOptions { strict?: boolean; format?: string }

export function diagnosticSummary(diagnostics: readonly Diagnostic[]) {
  const summary = { error: 0, warn: 0, info: 0 };
  for (const issue of diagnostics) summary[issue.severity]++;
  return summary;
}

export function diagnosticLocation({ file, line, column, field }: Diagnostic['source']): string {
  return `${file}:${line}${column === undefined ? '' : `:${column}`}${field ? ` (${field})` : ''}`;
}

export function showDiagnostics(diagnostics: readonly Diagnostic[]): void {
  for (const issue of diagnostics) {
    console.log(`[${issue.code}] ${issue.severity} ${diagnosticLocation(issue.source)} ${issue.message}\n  修复建议：${issue.suggestion}`);
  }
}

export async function runCheck(root: string, options: CheckOptions, requireConfig = false): Promise<0 | 1> {
  const format = options.format ?? 'text';
  if (format !== 'text' && format !== 'json') throw new CliError('check.invalid_format', '诊断格式应为 text 或 json。');
  let diagnostics: Diagnostic[];
  try {
    diagnostics = checkProject(await loadProject(root), builtinRules);
  } catch (error) {
    if (!(error instanceof ProjectError)) throw error;
    if (requireConfig && error.diagnostics.some(({ code }) => code === 'project.not_found')) throw error;
    diagnostics = sortDiagnostics(error.diagnostics);
  }
  const summary = diagnosticSummary(diagnostics);
  if (format === 'json') console.log(JSON.stringify({ diagnostics, summary }, null, 2));
  else {
    showDiagnostics(diagnostics);
    console.log(`检查完成：${summary.error} 个错误，${summary.warn} 个警告，${summary.info} 条提示。`);
  }
  return summary.error || (options.strict && summary.warn) ? 1 : 0;
}

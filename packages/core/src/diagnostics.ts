import type { Diagnostic } from '@changji/types';

const compareText = (a: string, b: string): number => a < b ? -1 : Number(a > b);

export function sortDiagnostics(diagnostics: Diagnostic[]): Diagnostic[] {
  return diagnostics.sort((a, b) =>
    compareText(a.source.file, b.source.file) || a.source.line - b.source.line
    || (a.source.column ?? 0) - (b.source.column ?? 0) || compareText(a.code, b.code)
    || compareText(a.source.field ?? '', b.source.field ?? '') || compareText(a.message, b.message));
}

import { isMap, isScalar, isSeq, parseDocument, stringify } from 'yaml';
import { CliError } from './files.js';

export const yamlText = (value: unknown): string => stringify(value, { lineWidth: 0 });

export function yamlDocument(raw: string) {
  const document = parseDocument(raw.replace(/^\uFEFF/u, ''));
  if (document.errors.length) throw new CliError('project.invalid_yaml', 'YAML 在读写之间发生变化或含有语法错误。');
  return document;
}

export function renderYaml(document: ReturnType<typeof yamlDocument>, original: string): string {
  return (original.startsWith('\uFEFF') ? '\uFEFF' : '')
    + document.toString({ lineWidth: 0 }).replaceAll('\n', original.includes('\r\n') ? '\r\n' : '\n');
}

export function editableNode(document: ReturnType<typeof yamlDocument>, path: readonly (number | string)[]) {
  const nodes = [document.contents, ...path.map((_, index) => document.getIn(path.slice(0, index + 1), true))];
  for (const node of nodes) {
    if (!(isMap(node) || isSeq(node) || isScalar(node)) || node.anchor || node.tag) return;
  }
  return nodes.at(-1);
}

export function editableScalar(document: ReturnType<typeof yamlDocument>, path: readonly (number | string)[]) {
  const last = editableNode(document, path);
  if (isScalar(last) && typeof last.value === 'string') return last;
}

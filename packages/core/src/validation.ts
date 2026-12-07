import { LineCounter, parseDocument } from 'yaml';
import type { Diagnostic, Source } from '@changji/types';

export type DataPath = readonly (string | number)[];
type ObjectValue = Record<string, unknown>;

function fieldName(path: DataPath): string {
  return path.map((part, index) => typeof part === 'number'
    ? `[${part}]`
    : index === 0 ? part : `.${part}`).join('');
}

export function isObject(value: unknown): value is ObjectValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function projectFile(rootRelativePath: string): string {
  return rootRelativePath.replaceAll('\\', '/');
}

export class Validation {
  readonly data: unknown;
  private readonly counter = new LineCounter();
  private readonly document;

  constructor(
    text: string,
    private readonly file: string,
    private readonly issues: Diagnostic[],
    private readonly offset = 0,
  ) {
    this.document = parseDocument(text, {
      lineCounter: this.counter,
      uniqueKeys: true,
      strict: true,
    });

    for (const error of this.document.errors) {
      const position = this.counter.linePos(error.pos[0]);
      this.issues.push({
        code: 'project.invalid_yaml',
        severity: 'error',
        source: { file, line: position.line + offset, column: position.col },
        message: `YAML 语法有误（${error.code}）。`,
        suggestion: '检查当前位置附近的缩进、引号和重复键。',
      });
    }
    if (this.document.errors.length > 0) return;

    try {
      this.data = this.document.toJS({ maxAliasCount: 100 });
    } catch {
      this.problem([], 'YAML 别名无法解析或展开次数超出限制。', '检查锚点是否存在，减少嵌套的别名引用。', 'project.invalid_yaml');
    }
  }

  source(path: DataPath): Source {
    let current = path;
    while (current.length > 0) {
      const node = this.document.getIn(current, true);
      if (node && typeof node === 'object' && 'range' in node && node.range) {
        const position = this.counter.linePos((node.range as readonly number[])[0] ?? 0);
        return { file: this.file, line: position.line + this.offset, column: position.col, field: fieldName(path) };
      }
      current = current.slice(0, -1);
    }
    const field = path.length > 0 ? fieldName(path) : undefined;
    return { file: this.file, line: this.offset + 1, field };
  }

  problem(path: DataPath, message: string, suggestion: string, code = 'project.invalid_field'): void {
    this.issues.push({ code, severity: 'error', source: this.source(path), message, suggestion });
  }

  object(value: unknown, path: DataPath): ObjectValue {
    if (isObject(value)) return value;
    this.problem(path, '此处应为映射对象。', '使用“字段: 值”的 YAML 映射。');
    return {};
  }

  list(value: unknown, path: DataPath, optional = false): unknown[] {
    if (value === undefined && optional) return [];
    if (Array.isArray(value)) return value;
    this.problem(path, '此处应为列表。', '使用短横线列表或 []。');
    return [];
  }

  string(value: unknown, path: DataPath): string {
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
    this.problem(path, '此处应为非空字符串。', '填写文本，纯数字或特殊值请加引号。');
    return '';
  }

  optionalString(value: unknown, path: DataPath): string | undefined {
    return value === undefined ? undefined : this.string(value, path);
  }

  id(value: unknown, path: DataPath): string {
    const id = this.string(value, path);
    if (id && !/^[a-z0-9][a-z0-9_-]*$/.test(id)) {
      this.problem(path, '标识只能使用小写英文字母、数字、下划线和短横线，且须以字母或数字开头。', '使用例如 ep01、lin_qiao 或 s01 的标识。');
    }
    return id;
  }

  strings(value: unknown, path: DataPath, ids = false): string[] {
    const entries = this.list(value, path, true);
    const seen = new Set<string>();
    return entries.map((entry, index) => {
      const item = [...path, index];
      const text = ids ? this.id(entry, item) : this.string(entry, item);
      if (text && seen.has(text)) this.duplicate(item, text);
      seen.add(text);
      return text;
    });
  }

  positive(value: unknown, path: DataPath, integer = false): number {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0
      && (!integer || Number.isSafeInteger(value))) return value;
    this.problem(path, integer ? '此处应为正整数。' : '此处应为有限正数。', '填写大于零的数值。');
    return 0;
  }

  finite(value: unknown, path: DataPath): number {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    this.problem(path, '此处应为有限数值。', '按故事分钟填写数字。');
    return 0;
  }

  stringMap(value: unknown, path: DataPath, required = false): Record<string, string> {
    if (value === undefined && !required) return {};
    const object = this.object(value, path);
    if (required && isObject(value) && Object.keys(object).length === 0) {
      this.problem(path, '外观锁定至少需要一个属性。', '写入固定的五官、发型或标记等属性。');
    }
    return Object.fromEntries(Object.entries(object).map(([key, entry]) => {
      if (!key.trim()) this.problem([...path, key], '属性名不能为空。', '填写可复用的属性名，例如“发型”。');
      return [key, this.string(entry, [...path, key])];
    }));
  }

  duplicate(path: DataPath, value: string): void {
    this.problem(path, `“${value}”重复。`, '删除多余项或给每条记录分配唯一标识。', 'project.duplicate');
  }
}

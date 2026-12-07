const { execFile } = require('node:child_process');
const { isAbsolute, relative, resolve, sep } = require('node:path');
const { promisify } = require('node:util');

const run = promisify(execFile);
const levels = new Set(['error', 'warn', 'info']);

function within(root, file) {
  const path = relative(root, file);
  return path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path);
}

function parseDiagnostics(root, stdout) {
  const payload = JSON.parse(stdout);
  if (!Array.isArray(payload?.diagnostics)) throw new Error('场记 CLI 未返回诊断数组。');
  const grouped = new Map();
  for (const issue of payload.diagnostics) {
    if (!issue || typeof issue !== 'object') continue;
    const { code, severity, message, suggestion, source } = issue;
    if (!source || typeof source.file !== 'string' || !source.file || isAbsolute(source.file)
      || !Number.isSafeInteger(source.line) || source.line < 1 || !levels.has(severity)
      || [code, message, suggestion].some((value) => typeof value !== 'string')) continue;
    const file = resolve(root, source.file);
    if (file === root || !within(root, file)) continue;
    const line = source.line - 1;
    const column = Number.isSafeInteger(source.column) && source.column > 0 ? source.column - 1 : 0;
    const issues = grouped.get(file) ?? [];
    issues.push({ code, severity, line, column, message: `${message}\n修复建议：${suggestion}` });
    grouped.set(file, issues);
  }
  return grouped;
}

async function check(node, entry, root, signal) {
  let stdout;
  try {
    ({ stdout } = await run(node, [entry, 'check', root, '--format', 'json'], {
      cwd: root, signal, windowsHide: true, timeout: 20_000, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8',
    }));
  } catch (error) {
    if (error.code !== 1 || !error.stdout) throw error;
    stdout = error.stdout;
  }
  return parseDiagnostics(root, stdout);
}

function isProjectYaml(relativePath) {
  const slashPath = relativePath.replaceAll('\\', '/');
  return /^(?:changji\.yaml|(?:characters|locations|props)\/[^/]+\.ya?ml|glossary\/terms\.yaml|episodes\/[^/]+\/(?:episode\.yaml|shots\.yaml|shots\/[^/]+\.ya?ml))$/iu.test(slashPath);
}

function isProjectText(relativePath) {
  const slashPath = relativePath.replaceAll('\\', '/');
  return isProjectYaml(slashPath)
    || /^(?:(?:bible|characters|locations|props)\/[^/]+\.md|episodes\/[^/]+\/script\.md)$/iu.test(slashPath);
}

module.exports = { check, isProjectText, isProjectYaml, parseDiagnostics, within };

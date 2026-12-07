import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { cli, replace, sampleRoot, tempDirectory, workspace } from './helpers.mjs';

const require = createRequire(new URL('../extensions/vscode/extension.cjs', import.meta.url));
const { check, isProjectText, isProjectYaml, parseDiagnostics } = require('./diagnostics.cjs');
const bundle = join(workspace, 'packages/cli/dist/index.js');

test('VS Code 诊断桥从真实 CLI 的退出码 1 读取错误和警告及其位置', async () => {
  const result = await check(process.execPath, bundle, sampleRoot);
  assert.deepEqual([...result.keys()].map((file) => file.slice(sampleRoot.length).replaceAll('\\', '/')), [
    '/episodes/ep01/shots.yaml', '/episodes/ep02/script.md',
  ]);
  const [appearance, glossary] = [...result.values()].flat();
  assert.equal(appearance.code, 'character.appearance_drift');
  assert.equal(appearance.severity, 'error');
  assert.match(appearance.message, /修复建议/u);
  const lines = (await readFile(join(sampleRoot, 'episodes/ep01/shots.yaml'), 'utf8')).split(/\r?\n/u);
  assert.match(lines[appearance.line], /齐肩卷发/u);
  assert.equal(glossary.severity, 'warn');
  assert.equal(glossary.line, 4);
  assert.equal(glossary.column, 0);
});

test('VS Code 诊断忽略越界路径、坏坐标和未知级别', () => {
  const base = { code: 'test.rule', severity: 'warn', message: '说明', suggestion: '建议' };
  const entries = [
    { ...base, source: { file: '../other/work.yaml', line: 1 } },
    { ...base, source: { file: join(workspace, 'package.json'), line: 1 } },
    { ...base, source: { file: 'changji.yaml', line: 0 } },
    { ...base, severity: 'notice', source: { file: 'changji.yaml', line: 1 } },
    { ...base, source: { file: 'episodes/ep01/shots.yaml', line: 2, column: 7 } },
  ];
  assert.deepEqual([...parseDiagnostics(sampleRoot, JSON.stringify({ diagnostics: entries }))], [[
    join(sampleRoot, 'episodes/ep01/shots.yaml'), [{ code: 'test.rule', severity: 'warn', line: 1, column: 6, message: '说明\n修复建议：建议' }],
  ]]);
  assert.throws(() => parseDiagnostics(sampleRoot, '{}'), /诊断数组/u);
});

test('语言高亮和保存触发只识别场记项目的数据路径', async () => {
  for (const file of ['changji.yaml', 'episodes/ep01/shots/01.yml', 'characters\\lin.yaml', 'glossary/terms.yaml']) {
    assert.equal(isProjectYaml(file), true);
  }
  for (const file of ['package.yaml', 'exports/example.yaml', 'other/characters/lin.yaml', 'episodes/ep01/storyboard.yaml']) {
    assert.equal(isProjectYaml(file), false);
  }
  assert.equal(isProjectText('episodes/ep01/script.md'), true);
  assert.equal(isProjectText('README.md'), false);
  const packageJson = JSON.parse(await readFile(join(workspace, 'extensions/vscode/package.json'), 'utf8'));
  assert.equal(packageJson.version, '0.3.0');
  assert.equal(packageJson.contributes.commands[0].command, 'changji.check');
  assert.equal(packageJson.capabilities.untrustedWorkspaces.supported, false);
});

test('扩展注册检查命令，填充 Problems，保存修复后清除旧诊断', async (t) => {
  const root = await tempDirectory(t);
  cli(['init', root, '--template', 'orbital-repair']);
  const issueFile = join(root, 'episodes/ep02/shots/04.yaml');
  const document = { uri: { scheme: 'file', fsPath: issueFile }, languageId: 'yaml' };
  const diagnostics = new Map();
  const commands = new Map();
  const config = { get: (name) => name === 'nodePath' ? process.execPath : true };
  const emptySubscription = () => ({ dispose() {} });
  let onSaved;
  let finishSave;
  const vscode = {
    languages: {
      createDiagnosticCollection: () => ({
        set(uri, issues) { diagnostics.set(uri.fsPath, issues); },
        delete(uri) { diagnostics.delete(uri.fsPath); finishSave?.(); },
        dispose() {},
      }),
      async setTextDocumentLanguage(doc, languageId) { doc.languageId = languageId; },
    },
    window: {
      activeTextEditor: { document },
      createOutputChannel: () => ({ appendLine() {}, dispose() {} }),
      showInformationMessage() {},
    },
    workspace: {
      isTrusted: true,
      getWorkspaceFolder: () => ({ uri: { fsPath: root } }),
      getConfiguration: () => config,
      findFiles: async () => [{ scheme: 'file', fsPath: join(root, 'changji.yaml') }],
      textDocuments: [document],
      createFileSystemWatcher: () => ({ onDidCreate: emptySubscription, onDidDelete: emptySubscription, dispose() {} }),
      onDidOpenTextDocument: emptySubscription,
      onDidSaveTextDocument(callback) { onSaved = callback; return emptySubscription(); },
      onDidChangeWorkspaceFolders: emptySubscription,
    },
    commands: { registerCommand(name, callback) { commands.set(name, callback); return emptySubscription(); } },
    Uri: { file: (fsPath) => ({ fsPath }) },
    Range: class { constructor(line, column) { this.line = line; this.column = column; } },
    Diagnostic: class { constructor(range, message, severity) { Object.assign(this, { range, message, severity }); } },
    DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2 },
  };
  const mod = { exports: {} };
  const source = await readFile(join(workspace, 'extensions/vscode/extension.cjs'), 'utf8');
  runInNewContext(source, { require: (id) => id === 'vscode' ? vscode : require(id), module: mod, AbortController, setTimeout, clearTimeout });
  const context = { subscriptions: [], asAbsolutePath: (name) => join(workspace, 'extensions/vscode', name) };
  t.after(() => context.subscriptions.forEach((subscription) => subscription.dispose()));
  await mod.exports.activate(context);
  assert.equal(document.languageId, 'changji');
  await commands.get('changji.check')();
  assert.equal(diagnostics.get(issueFile)[0].code, 'dialogue.orphan_speaker');
  assert.equal(diagnostics.get(issueFile)[0].severity, 1);
  await replace(issueFile, '贺扬', '贺央');
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('保存后未刷新场记诊断')), 5000);
    finishSave = () => { clearTimeout(timeout); resolve(); };
    onSaved(document);
  });
  assert.equal(diagnostics.has(issueFile), false);
});

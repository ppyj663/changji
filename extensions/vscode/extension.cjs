const { existsSync } = require('node:fs');
const { dirname, join, relative } = require('node:path');
const vscode = require('vscode');
const { check, isProjectText, isProjectYaml, within } = require('./diagnostics.cjs');

const diagnosticSeverity = {
  error: vscode.DiagnosticSeverity.Error, warn: vscode.DiagnosticSeverity.Warning, info: vscode.DiagnosticSeverity.Information,
};

function activate(context) {
  const collection = vscode.languages.createDiagnosticCollection('changji');
  const output = vscode.window.createOutputChannel('场记');
  const roots = new Map();
  const bundled = context.asAbsolutePath('cli/index.mjs');
  const entry = existsSync(bundled) ? bundled : context.asAbsolutePath('../../packages/cli/dist/index.js');
  let disposed = false;

  function forget(root) {
    const previous = roots.get(root);
    if (!previous) return;
    clearTimeout(previous.timer);
    previous.controller?.abort();
    for (const file of previous.files) collection.delete(vscode.Uri.file(file));
    roots.delete(root);
  }

  function rootFor(uri) {
    if (uri.scheme !== 'file') return;
    const folder = vscode.workspace.getWorkspaceFolder(uri)?.uri.fsPath;
    if (!folder) return;
    for (let current = dirname(uri.fsPath); within(folder, current); current = dirname(current)) {
      if (roots.has(current) || existsSync(join(current, 'changji.yaml'))) return current;
      if (relative(folder, current) === '') break;
    }
  }

  function highlight(document) {
    if (!['yaml', 'plaintext'].includes(document.languageId)) return;
    const root = rootFor(document.uri);
    if (root && isProjectYaml(relative(root, document.uri.fsPath))) {
      void vscode.languages.setTextDocumentLanguage(document, 'changji').then(undefined, () => undefined);
    }
  }

  async function refresh(root, state, manual) {
    const controller = new AbortController();
    state.controller = controller;
    try {
      if (!existsSync(entry)) throw new Error('场记 CLI 尚未构建，请在仓库根目录运行 pnpm build。');
      const node = vscode.workspace.getConfiguration('changji').get('nodePath', 'node');
      const diagnostics = await check(node, entry, root, controller.signal);
      if (controller.signal.aborted || disposed || roots.get(root) !== state) return;
      for (const file of state.files) if (!diagnostics.has(file)) collection.delete(vscode.Uri.file(file));
      state.files = new Set(diagnostics.keys());
      let count = 0;
      for (const [file, list] of diagnostics) {
        const issues = list.map(({ code, severity, line, column, message }) => {
          const range = new vscode.Range(line, column, line, column + 1);
          const issue = new vscode.Diagnostic(range, message, diagnosticSeverity[severity]);
          issue.source = '场记';
          issue.code = code;
          return issue;
        });
        count += issues.length;
        collection.set(vscode.Uri.file(file), issues);
      }
      if (manual) void vscode.window.showInformationMessage(`场记检查完成，共 ${count} 条诊断。`);
    } catch (error) {
      if (controller.signal.aborted || disposed) return;
      const message = error.code === 'ENOENT' ? '找不到 Node.js，请安装 Node.js >=22.13.0 或设置 changji.nodePath。'
        : error.signal ? '场记 CLI 检查超时或进程被中断。' : error.message;
      output.appendLine(`[${root}] ${message}`);
      if (manual) void vscode.window.showErrorMessage(`场记检查失败：${message}`);
    }
  }

  function schedule(root, manual = false) {
    if (disposed || !vscode.workspace.isTrusted) return;
    const state = roots.get(root) ?? { files: new Set() };
    roots.set(root, state);
    clearTimeout(state.timer);
    state.controller?.abort();
    if (manual) return refresh(root, state, true);
    state.timer = setTimeout(() => void refresh(root, state, false), 200);
  }

  async function discover() {
    const configs = await vscode.workspace.findFiles('**/changji.yaml', '**/{.git,node_modules,dist,exports,coverage}/**');
    for (const uri of configs) if (uri.scheme === 'file') schedule(dirname(uri.fsPath));
    for (const document of vscode.workspace.textDocuments) highlight(document);
  }

  function onSaved(document) {
    const uri = document.uri;
    const root = rootFor(uri);
    if (root && isProjectText(relative(root, uri.fsPath))
      && vscode.workspace.getConfiguration('changji', uri).get('checkOnSave', true)) schedule(root);
  }

  function onFilesChanged(uri) {
    const root = rootFor(uri);
    if (root && isProjectText(relative(root, uri.fsPath))) schedule(root);
  }

  const watcher = vscode.workspace.createFileSystemWatcher('**/*.{yaml,yml,md}', false, true, false);
  context.subscriptions.push(collection, output, watcher,
    watcher.onDidCreate(onFilesChanged),
    watcher.onDidDelete((uri) => {
      const parent = dirname(uri.fsPath);
      if (relative(parent, uri.fsPath) === 'changji.yaml' && roots.has(parent)) forget(parent);
      else onFilesChanged(uri);
    }),
    vscode.workspace.onDidOpenTextDocument(highlight),
    vscode.workspace.onDidSaveTextDocument(onSaved),
    vscode.workspace.onDidChangeWorkspaceFolders(({ removed }) => {
      for (const folder of removed) for (const root of roots.keys()) if (within(folder.uri.fsPath, root)) forget(root);
      void discover().catch((error) => output.appendLine(error.message));
    }),
    vscode.commands.registerCommand('changji.check', async () => {
      const active = vscode.window.activeTextEditor?.document.uri;
      const project = active && rootFor(active);
      if (project) return schedule(project, true);
      if (!roots.size) {
        await discover();
        if (!roots.size) return vscode.window.showWarningMessage('请先打开包含 changji.yaml 的项目文件夹。');
      }
      const choices = [...roots.keys()];
      const selected = choices.length === 1 ? choices[0] : await vscode.window.showQuickPick(choices, { placeHolder: '选择场记项目' });
      if (selected) return schedule(selected, true);
    }),
    { dispose() {
      disposed = true;
      for (const state of roots.values()) {
        clearTimeout(state.timer);
        state.controller?.abort();
      }
      roots.clear();
    } },
  );
  return discover().catch((error) => output.appendLine(error.message));
}

module.exports = { activate };

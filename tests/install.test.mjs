import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { workspace } from './helpers.mjs';

test('install.ps1 含 Node 版本检查、构建与用户 PATH 配置', async () => {
  const script = await readFile(join(workspace, 'install.ps1'), 'utf8');
  assert.match(script, /22\.13/);
  assert.match(script, /pnpm/);
  assert.match(script, /Path/);
  assert.match(script, /changji\.cmd/);
  assert.match(script, /ErrorActionPreference/);
});

test('仓库提供 Windows 启动器 bin/changji.cmd', async () => {
  const launcher = await readFile(join(workspace, 'bin/changji.cmd'), 'utf8');
  assert.match(launcher, /changji\.js/);
});

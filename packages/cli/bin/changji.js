#!/usr/bin/env node
import { existsSync } from 'node:fs';

const entry = new URL('../dist/index.js', import.meta.url);
if (existsSync(entry)) {
  await import(entry.href);
} else {
  process.stderr.write('[cli.build_missing] 请先在仓库根目录运行 pnpm build。\n');
  process.exitCode = 1;
}

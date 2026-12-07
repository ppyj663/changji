import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { rollup } from 'rollup';

const { version, engines } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const minimumNode = /^>=(\d+\.\d+\.\d+)$/u.exec(engines.node)?.[1];
if (!minimumNode) throw new Error('engines.node 应使用 >=主版本.次版本.修订版本。');
const notices = await readFile(new URL('../THIRD_PARTY_NOTICES.txt', import.meta.url), 'utf8');

const input = fileURLToPath(new URL('../dist/main.js', import.meta.url));
const bundle = await rollup({
  input,
  external: (id) => id.startsWith('node:'),
  plugins: [
    {
      name: 'changji-version',
      transform(code, id) {
        if (id === input) {
          return {
            code: code.replaceAll('CHANGJI_VERSION', JSON.stringify(version))
              .replaceAll('CHANGJI_MINIMUM_NODE', JSON.stringify(minimumNode)),
            map: null,
          };
        }
      },
    },
    nodeResolve({ preferBuiltins: true }),
    commonjs(),
  ],
});

try {
  await bundle.write({
    file: 'dist/index.js',
    format: 'esm',
    banner: `#!/usr/bin/env node\n/*!\n${notices.trimEnd()}\n*/`,
  });
} finally {
  await bundle.close();
}

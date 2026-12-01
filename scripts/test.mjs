// Bundles every tests/*.test.ts with esbuild and runs them with Node's built-in test runner.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.test-build');
await rm(out, { recursive: true, force: true });
const files = (await readdir(path.join(root, 'tests'))).filter((f) => f.endsWith('.test.ts'));
await build({
  absWorkingDir: root, entryPoints: files.map((f) => `tests/${f}`), outdir: out, bundle: true,
  platform: 'node', format: 'esm', outExtension: { '.js': '.mjs' }, sourcemap: 'inline', logLevel: 'warning',
});
const result = spawnSync(process.execPath, ['--enable-source-maps', '--test', ...files.map((f) => path.join(out, f.replace('.ts', '.mjs')))], { stdio: 'inherit' });
await rm(out, { recursive: true, force: true });
process.exit(result.status ?? 1);

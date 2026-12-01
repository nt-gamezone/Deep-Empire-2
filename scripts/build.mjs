// Production build and development server (esbuild).
//   node scripts/build.mjs            -> dist/
//   node scripts/build.mjs --serve    -> rebuilds on change and serves http://localhost:5173
//   BASE_PATH=/my-repo/ node scripts/build.mjs  -> absolute asset URLs (default is relative "./")
// A production build also writes play/index.html, the whole game in one uploadable file.
import { build, context } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const serve = process.argv.includes('--serve');
const basePath = (process.env.BASE_PATH || './').replace(/\/?$/, '/');

const options = {
  absWorkingDir: root,
  entryPoints: { game: 'src/main.ts' },
  outdir: 'dist/assets',
  bundle: true,
  format: 'iife',
  target: ['es2022', 'chrome100'],
  loader: { '.glsl': 'text', '.json': 'json' },
  minify: !serve,
  sourcemap: serve,
  logLevel: 'info',
};

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(path.join(root, 'public'), dist, { recursive: true });
const html = await readFile(path.join(root, 'index.html'), 'utf8');
await writeFile(path.join(dist, 'index.html'), html.replaceAll('./assets/', `${basePath}assets/`));
await writeFile(path.join(dist, '.nojekyll'), '');

if (serve) {
  const ctx = await context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: 'dist', port: Number(process.env.PORT) || 5173 });
  console.log(`Deep Empire running at http://localhost:${port}`);
} else {
  await build(options);
  // convenience copy for phones: scripts and styles inlined into a single page
  const asset = (name) => readFile(path.join(dist, 'assets', name), 'utf8');
  const js = (await asset('game.js')).replaceAll('</script', '<\\/script');
  const css = await asset('game.css');
  const icon = `data:image/svg+xml;base64,${Buffer.from(await asset('icon.svg')).toString('base64')}`;
  const single = html
    .replace(/\s*<link rel="manifest"[^>]*>/, '')
    .replace('./assets/icon.svg', () => icon)
    .replace('<link rel="stylesheet" href="./assets/game.css">', () => `<style>${css}</style>`)
    .replace('<script src="./assets/game.js" defer></script>', '')
    .replace('</body>', () => `<script>${js}</script>\n</body>`);
  await mkdir(path.join(root, 'play'), { recursive: true });
  await writeFile(path.join(root, 'play', 'index.html'), single);
  console.log('Build complete: dist/ and play/index.html');
}

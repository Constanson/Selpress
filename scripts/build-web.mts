/**
 * Build the browser bundle and the standalone single-file page.
 *
 * Outputs:
 *   web/dist/app.js      bundle used by the local server / development
 *   dist/index.html      single self-contained page (CSS + JS inlined)
 *
 * Run from anywhere:  node scripts/build-web.mts
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, '..');
const CORE = join(ROOT, 'core');
const requireCore = createRequire(join(CORE, 'package.json'));
const esbuild = requireCore('esbuild') as {
  build: (options: Record<string, unknown>) => Promise<{ errors: unknown[] }>;
};

export interface WebBuildResult {
  bundleBytes: number;
  singleBytes: number;
  singlePath: string;
}

export async function buildWeb(): Promise<WebBuildResult> {
  const result = await esbuild.build({
    entryPoints: [join(ROOT, 'web', 'app.ts')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2022'],
    outfile: join(ROOT, 'web', 'dist', 'app.js'),
    minify: false,
    logLevel: 'silent',
  });
  if (result.errors.length > 0) throw new Error('esbuild 打包 web/app.ts 失败');

  const js = readFileSync(join(ROOT, 'web', 'dist', 'app.js'), 'utf8');
  const css = readFileSync(join(ROOT, 'web', 'styles.css'), 'utf8');
  let html = readFileSync(join(ROOT, 'web', 'index.html'), 'utf8');

  const safeJs = js.replace(/<\/script>/gi, '<\\/script>');
  const cssTag = /<link rel="stylesheet" href="styles\.css">/;
  const jsTag = /<script type="module" src="\.\/dist\/app\.js"><\/script>/;
  if (!cssTag.test(html) || !jsTag.test(html)) {
    throw new Error('web/index.html 缺少预期的 styles.css 或 dist/app.js 引用');
  }
  html = html.replace(cssTag, () => `<style>\n${css}\n</style>`);
  html = html.replace(jsTag, () => `<script>\n${safeJs}\n</script>`);

  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  const singlePath = join(ROOT, 'dist', 'index.html');
  writeFileSync(singlePath, html, 'utf8');
  return {
    bundleBytes: Buffer.byteLength(js, 'utf8'),
    singleBytes: Buffer.byteLength(html, 'utf8'),
    singlePath,
  };
}

const isMain = process.argv[1] !== undefined
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const r = await buildWeb();
  console.log(`web/dist/app.js : ${(r.bundleBytes / 1024).toFixed(1)} KB`);
  console.log(`dist/index.html: ${(r.singleBytes / 1024).toFixed(1)} KB (自包含单页)`);
}

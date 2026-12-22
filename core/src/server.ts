/**
 * Local HTTP server (GUI backend + static file host + JSON API).
 *
 *   GET  /                -> web/index.html
 *   GET  /styles.css      -> web/styles.css
 *   GET  /dist/app.js     -> web/dist/app.js
 *   GET  /api/health      -> { status: 'ok', tool: 'selpress', version }
 *   POST /api/analyze     -> body: { text|fasta, methods?, format? } -> AnalyzeResult
 *
 * Assets come from `globalThis.__SELPRESS_EMBEDDED_ASSETS__` when the server
 * runs inside a Single Executable Application bundle, otherwise from the
 * repository's `web/` directory.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, extname } from 'node:path';
import { exec } from 'node:child_process';
import { analyzeText, VERSION } from './analyze.ts';
import { InputError } from './parse.ts';

export interface EmbeddedAsset {
  body: string;
  type: string;
}

type AssetMap = Record<string, EmbeddedAsset>;

export const SERVER_HELP = [
  'selpress - 本地 Web 界面',
  '',
  '用法:',
  '  selpress                启动本地服务并自动打开浏览器',
  '  selpress serve [选项]   同上',
  '',
  '选项:',
  '  --port <端口>           指定监听端口（默认 0 = 自动选择空闲端口）',
  '  --no-open               不自动打开浏览器',
  '  --version               显示版本',
  '  --help, -h              显示本帮助',
  '',
  'API:',
  '  GET  /api/health        健康检查',
  '  POST /api/analyze       请求体 JSON: {"text": "<FASTA/PHYLIP>", "methods": ["ng86","lwl85","yn00"]}',
].join('\n');

function embeddedAssets(): AssetMap | null {
  const g = globalThis as { __SELPRESS_EMBEDDED_ASSETS__?: AssetMap };
  return g.__SELPRESS_EMBEDDED_ASSETS__ ?? null;
}

function webRoot(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  return resolve(here, '..', '..', 'web');
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function loadAsset(pathname: string): { body: Buffer | string; type: string } | null {
  const clean = pathname === '/' ? '/index.html' : pathname;
  const emb = embeddedAssets();
  if (emb !== null) {
    const key = clean.split('?')[0];
    const hit = emb[key];
    return hit ? { body: hit.body, type: hit.type } : null;
  }
  const root = webRoot();
  const rel = clean.replace(/^\/+/, '');
  const full = resolve(root, rel);
  if (!full.startsWith(root)) return null;
  if (!existsSync(full)) return null;
  return {
    body: readFileSync(full),
    type: MIME[extname(full).toLowerCase()] ?? 'application/octet-stream',
  };
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req: IncomingMessage, limitBytes = 5 * 1024 * 1024): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new InputError('请求体过大（上限 5 MB）'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolvePromise(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function createHandler(): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = url.pathname;

    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { status: 'ok', tool: 'selpress', version: VERSION });
      return;
    }

    if (method === 'POST' && pathname === '/api/analyze') {
      readBody(req)
        .then((text) => {
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(text) as Record<string, unknown>;
          } catch {
            throw new InputError('请求体不是合法的 JSON');
          }
          const seqText = typeof payload.text === 'string'
            ? payload.text
            : (typeof payload.fasta === 'string' ? payload.fasta : null);
          if (seqText === null) throw new InputError('请求体缺少 text 字段（FASTA/PHYLIP 文本）');
          const methods = payload.methods as string | string[] | undefined;
          const fmt = payload.format as string | undefined;
          if (fmt !== undefined && fmt !== 'auto' && fmt !== 'fasta' && fmt !== 'phylip') {
            throw new InputError(`format 取值无效："${String(fmt)}"`);
          }
          const result = analyzeText(seqText, methods, { format: fmt ?? 'auto', file: null });
          sendJson(res, 200, result);
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          const status = err instanceof InputError ? 400 : 500;
          sendJson(res, status, { error: msg });
        });
      return;
    }

    if (method === 'GET' && (pathname === '/' || pathname === '/index.html'
      || pathname === '/styles.css' || pathname === '/dist/app.js')) {
      const asset = loadAsset(pathname);
      if (asset !== null) {
        const body = typeof asset.body === 'string' ? Buffer.from(asset.body, 'utf8') : asset.body;
        res.writeHead(200, {
          'Content-Type': asset.type,
          'Content-Length': body.length,
          'Cache-Control': 'no-store',
        });
        res.end(body);
        return;
      }
    }

    sendJson(res, 404, { error: `未找到资源：${pathname}` });
  };
}

export interface ServerHandle {
  server: Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

export function openBrowser(url: string): void {
  let cmd: string;
  if (process.platform === 'win32') cmd = `cmd /c start "" "${url}"`;
  else if (process.platform === 'darwin') cmd = `open "${url}"`;
  else cmd = `xdg-open "${url}"`;
  exec(cmd, () => { /* ignore browser launch errors */ });
}

export function startServer(options: { port?: number; host?: string } = {}): Promise<ServerHandle> {
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 0;
  const handler = createHandler();
  return new Promise((resolvePromise, reject) => {
    const server = createServer(handler);
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      if (addr === null || typeof addr === 'string') {
        reject(new Error('无法获取监听端口'));
        return;
      }
      const url = `http://${host}:${addr.port}/`;
      resolvePromise({
        server,
        port: addr.port,
        url,
        close: () => new Promise<void>((res) => { server.close(() => res()); }),
      });
    });
  });
}

export async function runServerCli(argv: string[]): Promise<void> {
  let port = 0;
  let open = process.env.SELPRESS_NO_OPEN !== '1';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--port') {
      const v = argv[++i];
      port = Number(v);
      if (v === undefined || !Number.isInteger(port) || port < 0 || port > 65535) {
        console.error(`错误: --port 取值无效："${String(v)}"`);
        process.exitCode = 1;
        return;
      }
    } else if (a === '--no-open') {
      open = false;
    } else if (a === '--help' || a === '-h') {
      console.log(SERVER_HELP);
      return;
    } else if (a === '--version') {
      console.log(`selpress ${VERSION}`);
      return;
    } else {
      console.error(`错误: 未知参数 "${a}"（使用 --help 查看用法）`);
      process.exitCode = 1;
      return;
    }
  }
  const handle = await startServer({ port });
  console.log(`Selpress 已启动: ${handle.url}`);
  console.log('在浏览器中打开上述地址即可使用；按 Ctrl+C 退出。');
  if (open) openBrowser(handle.url);
}

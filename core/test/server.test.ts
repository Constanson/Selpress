import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, type ServerHandle } from '../src/server.ts';

let handle: ServerHandle;

before(async () => {
  handle = await startServer({ port: 0 });
});

after(async () => {
  await handle.close();
});

test('GET /api/health', async () => {
  const res = await fetch(`${handle.url}api/health`);
  assert.equal(res.status, 200);
  const body = await res.json() as { status: string; tool: string; version: string };
  assert.equal(body.status, 'ok');
  assert.equal(body.tool, 'selpress');
  assert.equal(body.version, '0.1.0');
});

test('GET / serves the UI page', async () => {
  const res = await fetch(handle.url);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/html/);
  const html = await res.text();
  assert.ok(html.includes('Selpress'));
  assert.ok(html.includes('seq-input'));
  assert.ok(html.includes('omega-chart'));
  assert.ok(html.includes('scatter-chart'));
});

test('GET /styles.css and /dist/app.js are served', async () => {
  const css = await fetch(`${handle.url}styles.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type') ?? '', /text\/css/);
  assert.ok((await css.text()).includes('--primary'));

  const js = await fetch(`${handle.url}dist/app.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type') ?? '', /javascript/);
  const code = await js.text();
  assert.ok(code.length > 2000);
  assert.ok(code.includes('seq-input'));
});

test('POST /api/analyze computes results from JSON body', async () => {
  const fasta = `>A\n${'GCT'.repeat(12)}\n>B\n${'GCC'.repeat(4)}${'GCT'.repeat(8)}\n`;
  const res = await fetch(`${handle.url}api/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: fasta, methods: ['ng86', 'lwl85'] }),
  });
  assert.equal(res.status, 200);
  const body = await res.json() as {
    tool: string;
    input: { sequences: number; codons: number };
    results: { method: string; seq1: string; seq2: string; sites: number; dS: number | null }[];
  };
  assert.equal(body.tool, 'selpress');
  assert.equal(body.input.sequences, 2);
  assert.equal(body.input.codons, 12);
  assert.equal(body.results.length, 2);
  assert.deepEqual(body.results.map((r) => r.method), ['ng86', 'lwl85']);
  assert.ok(body.results.every((r) => r.sites === 12 && r.dS !== null));
});

test('POST /api/analyze accepts the "fasta" alias and string methods', async () => {
  const fasta = `>A\n${'GCT'.repeat(6)}\n>B\n${'GCC'.repeat(2)}${'GCT'.repeat(4)}\n`;
  const res = await fetch(`${handle.url}api/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fasta, methods: 'ng86' }),
  });
  assert.equal(res.status, 200);
  const body = await res.json() as { results: unknown[] };
  assert.equal(body.results.length, 1);
});

test('POST /api/analyze input errors -> 400 with error message', async () => {
  const cases: { body: string; pattern: RegExp }[] = [
    { body: 'not json', pattern: /不是合法的 JSON/ },
    { body: JSON.stringify({ methods: ['ng86'] }), pattern: /缺少 text 字段/ },
    { body: JSON.stringify({ text: '>A\nATG\n>B\nATGA\n' }), pattern: /长度/ },
    { body: JSON.stringify({ text: '>A\nATGAAA\n>B\nATGAAA\n', format: 'nexus' }), pattern: /format 取值无效/ },
  ];
  for (const c of cases) {
    const res = await fetch(`${handle.url}api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: c.body,
    });
    assert.equal(res.status, 400, `body: ${c.body}`);
    const body = await res.json() as { error: string };
    assert.match(body.error, c.pattern);
  }
});

test('unknown routes -> 404 JSON', async () => {
  const res = await fetch(`${handle.url}no-such-page`);
  assert.equal(res.status, 404);
  const body = await res.json() as { error: string };
  assert.match(body.error, /未找到资源/);
});

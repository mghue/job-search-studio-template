import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';

// Exercise the actual handlers and migrations against an isolated SQLite database.
const sqlite = new DatabaseSync(':memory:');
for (const filename of readdirSync(new URL('../drizzle/', import.meta.url)).filter(name => name.endsWith('.sql')).sort()) {
  sqlite.exec(readFileSync(new URL(`../drizzle/${filename}`, import.meta.url), 'utf8'));
}
globalThis.__jobTestEnv = { DB: { prepare(sql) {
  const statement = sqlite.prepare(sql);
  return { bind(...values) {
    return { async run() { const result = statement.run(...values); return { meta: { changes: result.changes } }; }, async first() { return statement.get(...values) ?? null; } };
  }, async all() { return { results: statement.all() }; } };
} } };
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const dataModule = 'data:text/javascript;base64,' + Buffer.from(compile(readFileSync(new URL('../lib/job-data.ts', import.meta.url), 'utf8').replace('import { env } from "cloudflare:workers";', 'const env = globalThis.__jobTestEnv;'))).toString('base64');
const routeSource = readFileSync(new URL('../app/api/leads/route.ts', import.meta.url), 'utf8').replace('"../../../lib/job-data"', JSON.stringify(dataModule));
const { POST, PATCH, GET } = await import('data:text/javascript;base64,' + Buffer.from(compile(routeSource)).toString('base64'));
const request = (method, payload) => new Request('https://example.test/api/leads', { method, body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' } });

test('lead editing persists fields, keeps identity, and protects URL uniqueness', async () => {
  const created = await POST(request('POST', { title: 'AV Manager', company: 'Example', url: 'https://example.test/jobs/1?utm_source=test', notes: 'Original', priority: 'High' }));
  assert.equal(created.status, 201);
  const { lead } = await created.json();
  const changed = await PATCH(request('PATCH', { id: lead.id, title: 'Director of AV', company: 'Example Studios', location: 'Example City', source: 'Careers', url: 'https://example.test/jobs/updated?utm_source=test', fit: 'Leadership', notes: 'Prepare portfolio', pay_range: '$140,000–$180,000/year', stage: 'Shortlist', priority: 'Medium' }));
  assert.equal(changed.status, 200);
  const updated = (await changed.json()).lead;
  assert.equal(updated.title, 'Director of AV');
  assert.equal(updated.notes, 'Prepare portfolio');
  assert.equal(updated.url, 'https://example.test/jobs/updated');
  assert.equal(updated.found_at, lead.found_at);
  assert.equal(updated.id, lead.id);
  assert.equal(updated.stage, 'Shortlist');
  assert.equal(updated.pay_range, '$140,000–$180,000/year');
  await POST(request('POST', { title: 'Other', company: 'Second', url: 'https://example.test/jobs/2' }));
  assert.equal((await PATCH(request('PATCH', { id: lead.id, url: 'https://example.test/jobs/2' }))).status, 409);
  assert.equal((await PATCH(request('PATCH', { id: lead.id, url: 'javascript:alert(1)' }))).status, 400);
  assert.equal((await PATCH(request('PATCH', { id: lead.id, title: '' }))).status, 400);
  assert.equal((await PATCH(request('PATCH', { id: lead.id, priority: 'Invalid' }))).status, 400);
  assert.equal((await PATCH(request('PATCH', { id: lead.id, notes: 42 }))).status, 400);
  assert.equal((await PATCH(request('PATCH', { id: 'missing', notes: 'Test' }))).status, 404);
  const cleared = (await (await PATCH(request('PATCH', { id: lead.id, notes: '', pay_range: '' }))).json()).lead;
  assert.equal(cleared.notes, '');
  assert.equal(cleared.pay_range, '');
  assert.equal(cleared.title, 'Director of AV');
  assert.equal((await (await GET()).json()).leads.length, 2);
});

test('malformed lead requests and credential-bearing URLs return validation errors',async()=>{
 assert.equal((await POST(request('POST',null))).status,400);
 assert.equal((await PATCH(request('PATCH',[]))).status,400);
 assert.equal((await POST(new Request('https://example.test/api/leads',{method:'POST',body:'not json'}))).status,400);
 assert.equal((await POST(request('POST',{title:'Manager',company:'Example',url:'https://user:password@example.test/job'}))).status,400);
});

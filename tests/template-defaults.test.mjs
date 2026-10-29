import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('template has blank identity, no hosted project identity and no source credentials',()=>{
 const career=read('lib/career.ts');
 const seed=career.slice(career.indexOf('export const emptyWorkspace'));
 for(const field of ['name','headline','location','email','phone','linkedin','summary']) assert.ok(seed.includes(field+': ""'));
 for(const list of ['sources','entries','drafts']) assert.ok(seed.includes(list+': []'));
 const hosting=JSON.parse(read('.openai/hosting.json'));assert.equal(hosting.d1,'DB');assert.equal(hosting.project_id,undefined);
 for(const line of read('.env.example').split('\n').filter(l=>l.trim()&&!l.trim().startsWith('#'))) assert.match(line,/^[A-Z_]+=\s*$/);
});
test('paid resume and search workflows stay retired',()=>{
 for(const path of ['app/api/claude/resume/route.ts','app/api/claude/search/route.ts']){
  const code=read(path);const handler=code.slice(code.lastIndexOf('export async function POST'));
  assert.match(handler,/410/);assert.doesNotMatch(handler,/fetch\s*\(/);
 }
});

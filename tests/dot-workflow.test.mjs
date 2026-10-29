import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
for(const path of ['search','resume','resume/batch','maintenance'])test(`retired ${path} endpoint cannot charge or change data, including stale streaming clients`,async()=>{
 const source=read(`app/api/claude/${path}/route.ts`);
 const declaration=source.slice(source.indexOf('export async function POST('));
 const {POST}=await import(compile('const json=(v,status=200)=>Response.json(v,{status});\n'+declaration));
 const native=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw new Error('Network should never run');};
 try{for(const headers of [{},{'X-Stream-Response':'1'},{'oai-authenticated-user-id':'owner'}]){const result=await POST(new Request('https://studio.test/',{method:'POST',headers,body:'not even JSON'}));assert.equal(result.status,410);assert.match((await result.json()).error,/No paid call or data change/);}assert.equal(calls,0);}finally{globalThis.fetch=native;}
});
test('model configuration is retired without calling provider and no production frontend imports paid components',async()=>{
 const source=read('app/api/claude/resume/route.ts');
 const declaration=source.slice(source.indexOf('export async function GET('),source.indexOf('async function handlePOST'));
 const {GET}=await import(compile('const json=(v,status=200)=>Response.json(v,{status});\n'+declaration));
 assert.deepEqual(await (await GET()).json(),{configured:false,models:[],defaultModel:'',retired:true});
 for(const path of ['app/page.tsx','app/review/page.tsx','app/prepare/page.tsx','app/top-resumes/page.tsx','app/all-resumes/page.tsx','app/maintenance/page.tsx'])assert.doesNotMatch(read(path),/import.*(?:claude-search-partner|claude-resume-assistant)|fetch\(['"]\/api\/claude\/[^\n]+method:\s*['"]POST/);
});
test('review UI keeps editing, history, conflict handling and historical provenance with honest copy requests',()=>{
 const page=read('app/review/page.tsx'),components=read('components/studio-workflow.tsx');
 for(const invariant of ['patchApplication(d,values)','DocumentHistory','SkillOverlapReview','parseDraftRecovery','if (!response.ok) throw new Error','setSaveError(message)','ReviewProvenance'])assert.ok(page.includes(invariant),invariant);
 assert.match(components,/This copies a request, not a message/);assert.match(components,/Not separately recorded/);assert.match(components,/Not recorded/);assert.match(components,/Historical model review/);
 const employerLink=page.match(/<a href={draft.url}[^>]*>/)?.[0];assert.ok(employerLink);assert.doesNotMatch(employerLink,/onClick/);
});
test('Prepare excludes finished linked jobs consistently and preserves standalone drafts without mutating records',async()=>{
 const {isPreparationLead,preparationDrafts}=await import(compile(read('lib/studio-workflow.ts')));
 const stages=['New','Researching','Shortlist','Closed','aPpLiEd',' rejected ','Withdrawn','Interview','Offer'];
 const leads=stages.map((stage,i)=>({id:String(i),stage}));
 const workspace={drafts:[...leads.map(l=>({id:'d'+l.id,leadId:l.id,status:'In review'})),{id:'standalone',leadId:'',status:'In review'},{id:'submitted',leadId:'0',status:'Submitted'},{id:'orphan',leadId:'missing',status:'In review'}]};
 const original=JSON.stringify(workspace);
 assert.deepEqual(leads.filter(isPreparationLead).map(l=>l.stage),['New','Researching','Shortlist']);
 assert.deepEqual(preparationDrafts(workspace,leads).map(d=>d.id),['d0','d1','d2','standalone']);
 assert.deepEqual(preparationDrafts(workspace,null).map(d=>d.id),['standalone']);assert.equal(JSON.stringify(workspace),original);
});
test('home view URLs survive refresh and history navigation, keeping unrelated query data',async()=>{
 const {studioViewFromUrl,studioViewUrl}=await import(compile(read('lib/studio-workflow.ts')));
 let current='https://studio.test/?view=reports&keep=yes';const history=[current];
 for(const view of ['leads','brief','reports']){current=new URL(studioViewUrl(current,view),'https://studio.test').href;history.push(current);assert.equal(studioViewFromUrl(current),view);assert.equal(new URL(current).searchParams.get('keep'),'yes');}
 assert.deepEqual(history.map(studioViewFromUrl),['reports','leads','brief','reports']);assert.equal(studioViewFromUrl(history[2]),'brief');assert.equal(studioViewFromUrl(history[3]),'reports');
 const home=read('app/page.tsx');assert.match(home,/window.history.pushState/);assert.match(home,/addEventListener\("popstate",sync\)/);assert.match(home,/removeEventListener\("popstate",sync\)/);
});

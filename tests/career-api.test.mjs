import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import ts from 'typescript';
const db=new DatabaseSync(':memory:');
for(const f of readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'));
globalThis.__careerTestDB={prepare(sql){const s=db.prepare(sql);let values=[];return {bind(...v){values=v;return this},async run(){return {meta:{changes:s.run(...values).changes}}},async first(){return s.get(...values)??null},async all(){return {results:s.all(...values)}}}},async batch(statements){return Promise.all(statements.map(statement=>statement.run()))}};
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const url=s=>'data:text/javascript;base64,'+Buffer.from(compile(s)).toString('base64');
const model=url(readFileSync(new URL('../lib/career.ts',import.meta.url),'utf8').replace('"zod"',JSON.stringify(import.meta.resolve('zod'))));
const storage=url('export function database(){return globalThis.__careerTestDB} export function failure(e){throw e}');
const careerStorage=url(readFileSync(new URL('../lib/career-storage.ts',import.meta.url),'utf8').replace('"./career"',JSON.stringify(model)));
const route=url(readFileSync(new URL('../app/api/career/route.ts',import.meta.url),'utf8').replace('"../../../lib/job-data"',JSON.stringify(storage)).replace('"../../../lib/career"',JSON.stringify(model)).replace('"../../../lib/career-storage"',JSON.stringify(careerStorage)));
const {GET,PUT,PATCH}=await import(route);const {emptyWorkspace,workspaceSchema}=await import(model);
const {saveCareerWorkspace}=await import(careerStorage);
const put=b=>PUT(new Request('https://example.test/api/career',{method:'PUT',body:JSON.stringify(b)}));
const patch=b=>PATCH(new Request('https://example.test/api/career',{method:'PATCH',body:JSON.stringify(b)}));
test('career revisions preserve history and reject stale edits atomically',async()=>{
 let first=await (await GET()).json();assert.equal(first.revision,0);
 assert.ok(Object.values(first.workspace.profile).every(value=>value === ""));
 for(const key of ["sources","entries","drafts"])assert.deepEqual(first.workspace[key],[]);
 const workspace=structuredClone(emptyWorkspace);workspace.profile.headline='Confirmed AV experience';
 assert.equal((await put({workspace,revision:0})).status,200);
 const next=structuredClone(workspace);next.profile.headline='Updated AV experience';
 assert.equal((await put({workspace:next,revision:1})).status,200);
 assert.equal((await put({workspace,revision:1})).status,409);
 assert.equal((await (await GET()).json()).workspace.profile.headline,'Updated AV experience');
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM career_revisions').get().n,2);
 assert.equal(JSON.parse(db.prepare('SELECT data FROM career_revisions WHERE revision=1').get().data).profile.headline,'Confirmed AV experience');
 assert.equal((await put({workspace:next,revision:-1})).status,400);
 assert.equal((await PUT(new Request('https://example.test',{method:'PUT',body:'{bad'}))).status,400);
});
test('source integrity and unsafe application links are rejected',async()=>{
 const workspace=structuredClone(emptyWorkspace);
 workspace.entries=[{id:'e',title:'Fact',category:'Experience',body:'Example',evidence:'Resume',status:'Resume supported',tags:[],sourceIds:['missing']}];
 assert.equal(workspaceSchema.safeParse(workspace).success,false);
 workspace.sources=[{id:'missing',name:'Example',text:'test',disposition:'review',note:''}];
 assert.equal(workspaceSchema.safeParse(workspace).success,true);
 workspace.sources.push(workspace.sources[0]);assert.equal(workspaceSchema.safeParse(workspace).success,false);
 workspace.sources.pop();workspace.drafts=[{id:'a',name:'Application',company:'',role:'',leadId:'',url:'javascript:alert(1)',status:'Working draft',resume:'',letter:'',notes:''}];
 assert.equal((await put({workspace,revision:2})).status,400);
});
test('job evidence mappings survive saves and cannot claim support without evidence', async()=>{
 const workspace=structuredClone(emptyWorkspace);
 workspace.sources=[{id:'s',name:'Resume',text:'Example',disposition:'source',note:''}];
 workspace.entries=[{id:'e',title:'Commissioning',category:'Client portfolio',body:'Client work through employer',evidence:'Resume',status:'Resume supported',tags:[],sourceIds:['s']}];
 const requirement={id:'r',text:'Commission integrated systems',importance:'Required',match:'Supported',evidenceIds:['e'],note:'Related experience'};
 workspace.drafts=[{id:'d',name:'Role',company:'Employer',role:'Engineer',leadId:'',url:'https://example.com/job',status:'Working draft',resume:'',letter:'',notes:'',jobDescription:'Employer role summary',checkedOn:'2026-10-06',requirements:[requirement]}];
 const rev=(await (await GET()).json()).revision;
 assert.equal((await put({workspace,revision:rev})).status,200);
 const saved=(await (await GET()).json()).workspace;
 assert.deepEqual(saved.drafts[0].requirements,[requirement]);
 workspace.drafts[0].requirements[0].evidenceIds=[];
 assert.equal(workspaceSchema.safeParse(workspace).success,false);
 workspace.drafts[0].requirements[0].match='Gap';
 assert.equal(workspaceSchema.safeParse(workspace).success,true);
 workspace.drafts[0].requirements[0].evidenceIds=['missing'];
 assert.equal(workspaceSchema.safeParse(workspace).success,false);
});
test('mapped briefs exclude unconfirmed and excluded claims',async()=>{
 const code=readFileSync(new URL('../lib/tailoring.ts',import.meta.url),'utf8');
 const {applicationBrief}=await import(url(code));
 const entries=[{id:'good',category:'Project portfolio',title:'Known project',body:'Documented commissioning',evidence:'Resume',status:'Resume supported'},{id:'bad',category:'Skills',title:'Unsupported claim',body:'Secret fake claim',evidence:'None',status:'Excluded'},{id:'historical',category:'Historical reference',title:'Employer role',body:'Historical employer duties',evidence:'Employer JD',status:'Resume supported'}];
 const text=applicationBrief({role:'Engineer',company:'Test',url:'',notes:'',jobDescription:'Complete employer posting',jobDescriptionKind:'Full posting',requirements:[{text:'Builds',importance:'Required',match:'Supported',evidenceIds:['good','bad'],note:''}]},entries,'Example Candidate');
 assert.match(text,/Documented commissioning/);assert.doesNotMatch(text,/Secret fake claim|Historical employer duties/);assert.match(text,/Google Docs/);assert.match(text,/Do not create PDFs/);
});

test('review requests and revised resumes round-trip without losing other career evidence', async()=>{
 const current=await (await GET()).json();
 const workspace=structuredClone(current.workspace);
 const request={id:'review-1',text:'Emphasize commissioning leadership',status:'Open',createdAt:'2026-10-08T12:00:00.000Z'};
 workspace.drafts[0].editRequests=[request];
 workspace.drafts[0].jobDescriptionKind='Full posting';
 assert.equal((await put({workspace,revision:current.revision})).status,200);
 const saved=await (await GET()).json();
 assert.deepEqual(saved.workspace.drafts[0].editRequests,[request]);
 assert.equal(saved.workspace.drafts[0].jobDescriptionKind,'Full posting');
 assert.deepEqual(saved.workspace.entries,current.workspace.entries);
 saved.workspace.drafts[0].resume='Revised resume for review';
 saved.workspace.drafts[0].editRequests[0].status='Addressed';
 assert.equal((await put({workspace:saved.workspace,revision:saved.revision})).status,200);
 assert.equal((await put({workspace,revision:current.revision})).status,409);
 const revised=await (await GET()).json();
 assert.equal(revised.workspace.drafts[0].resume,'Revised resume for review');
 assert.equal(revised.workspace.drafts[0].editRequests[0].status,'Addressed');
 revised.workspace.drafts[0].editRequests[0].text='';
 assert.equal(workspaceSchema.safeParse(revised.workspace).success,false);
});

test('tailoring briefs refuse summary-only descriptions',async()=>{
 const code=readFileSync(new URL('../lib/tailoring.ts',import.meta.url),'utf8');
 const {applicationBrief}=await import(url(code));
 const message=applicationBrief({role:'Engineer',company:'Test',url:'',notes:'',jobDescription:'A brief snippet',requirements:[]},[], 'Example Candidate');
 assert.match(message,/Import the full employer posting/);assert.doesNotMatch(message,/Prepare a tailored resume/);
});

test('new application plans and custom terms round-trip and invalid dates fail',async()=>{
 const current=await (await GET()).json();const workspace=structuredClone(current.workspace);
 workspace.drafts[0].applicationPlan={nextAction:'Review tailored resume',dueDate:'2026-10-12',followUpDate:'',submittedOn:'',interviewDate:''};workspace.drafts[0].customTerms=['AAC-ELD'];
 assert.equal((await put({workspace,revision:current.revision})).status,200);
 assert.equal((await (await GET()).json()).workspace.drafts[0].customTerms[0],'AAC-ELD');
 workspace.drafts[0].applicationPlan.dueDate='2026-02-30';assert.equal(workspaceSchema.safeParse(workspace).success,false);
 assert.equal((await put(null)).status,400);
});

test('draft saves split and reload large application documents without changing unrelated records',async()=>{
 const current=await (await GET()).json();const workspace=structuredClone(current.workspace);
 const first=workspace.drafts[0];
 const second={...structuredClone(first),id:'second-draft',name:'Second role',company:'Second employer',resume:'Existing resume'.repeat(500),letter:'Existing letter',jobDescription:'Existing posting'.repeat(1000)};
 workspace.drafts.push(second);
 assert.equal((await put({workspace,revision:current.revision})).status,200);
 const before=await (await GET()).json();
 const edited={...before.workspace.drafts[0],jobDescription:'Complete posting '.repeat(3000),jobDescriptionKind:'Full posting'};
 const response=await patch({draft:edited,revision:before.revision});assert.equal(response.status,200);
 const result=await response.json();
 const latest=JSON.parse(db.prepare('SELECT data FROM career_revisions WHERE revision=?').get(result.revision).data);
 assert.equal(latest.documentStorage,'split-v1');assert.equal(latest.drafts[0].resume,'');assert.equal(latest.drafts[0].jobDescription,undefined);
 const reloaded=await (await GET()).json();assert.equal(reloaded.workspace.drafts[0].jobDescription,edited.jobDescription);assert.equal(reloaded.workspace.drafts[1].resume,second.resume);assert.deepEqual(reloaded.workspace.entries,before.workspace.entries);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM application_documents').get().n>=2,true);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM application_document_versions WHERE draft_id=?').get(edited.id).n>=1,true);
 const unrelated=structuredClone(reloaded.workspace);unrelated.profile.headline='Concurrent wiki update';
 assert.equal((await put({workspace:unrelated,revision:reloaded.revision})).status,200);
 const rebased=await patch({draft:{...edited,notes:'Saved after an unrelated wiki update'},revision:reloaded.revision});assert.equal(rebased.status,200);
 const afterRebase=await (await GET()).json();assert.equal(afterRebase.workspace.profile.headline,'Concurrent wiki update');assert.equal(afterRebase.workspace.drafts[0].notes,'Saved after an unrelated wiki update');
 const versionsBefore=db.prepare('SELECT COUNT(*) AS n FROM application_document_versions').get().n;
 assert.equal((await patch({draft:{...edited,resume:'stale overwrite'},revision:before.revision})).status,409);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM application_document_versions').get().n,versionsBefore);
 assert.equal((await (await GET()).json()).workspace.drafts[0].resume,edited.resume);
});

test('submitted transitions capture the exact resume fingerprint once and outcomes round-trip',async()=>{
 const current=await (await GET()).json();const draft=structuredClone(current.workspace.drafts[0]);
 draft.status='Submitted';draft.resume='Verified resume text for 42 systems';draft.applicationPlan={...(draft.applicationPlan || {}),nextAction:'Wait for confirmed response',dueDate:'',followUpDate:'2026-10-30',submittedOn:'2026-10-22',interviewDate:''};
 draft.submissionSnapshots=[{id:'client-forged',capturedAt:'2026-10-22T20:00:00.000Z',workspaceRevision:1,fingerprintVersion:'sha256-utf8-v1',resumeHash:'0'.repeat(64),resumeWordCount:999,submittedOn:'2026-10-22'}];
 let response=await patch({draft,revision:current.revision});assert.equal(response.status,200);
 let result=await response.json();assert.equal(result.draft.submissionSnapshots.length,1);
 const snapshot=result.draft.submissionSnapshots[0];
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(draft.resume));
 const expected=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 assert.equal(snapshot.resumeHash,expected);assert.notEqual(snapshot.id,'client-forged');assert.equal(snapshot.resumeWordCount,6);assert.equal(snapshot.submittedOn,'2026-10-22');assert.equal(snapshot.workspaceRevision,result.revision);
 const outcome={stage:'Interview',updatedAt:'2026-10-22T22:00:00.000Z',note:'First-round interview confirmed by owner'};
 response=await patch({draft:{...result.draft,outcome},revision:result.revision});assert.equal(response.status,200);result=await response.json();
 assert.deepEqual(result.draft.outcome,outcome);assert.equal(result.draft.submissionSnapshots.length,1);
 const reloaded=await (await GET()).json();assert.deepEqual(reloaded.workspace.drafts[0].outcome,outcome);assert.equal(reloaded.workspace.drafts[0].submissionSnapshots.length,1);
});

test('rebased draft saves return the fresh full workspace before advancing the client revision',async()=>{
 const stale=await (await GET()).json();assert.ok(stale.workspace.drafts[1]);
 const concurrent=structuredClone(stale.workspace);concurrent.drafts[1].notes='Concurrent note on draft B';
 assert.equal((await put({workspace:concurrent,revision:stale.revision})).status,200);
 const draftA={...stale.workspace.drafts[0],notes:'Rebased note on draft A'};
 const response=await patch({draft:draftA,revision:stale.revision});assert.equal(response.status,200);
 const rebased=await response.json();assert.equal(rebased.workspace.drafts[0].notes,'Rebased note on draft A');assert.equal(rebased.workspace.drafts[1].notes,'Concurrent note on draft B');
});

test('blank submitted date uses the Pacific calendar at the UTC date boundary',async()=>{
 const current=await (await GET()).json();const review=structuredClone(current.workspace);review.drafts[0].status='In review';
 const first=await saveCareerWorkspace(globalThis.__careerTestDB,review,current.revision,'2026-10-23T01:59:00.000Z');assert.ok(first);
 const submitted=structuredClone(first.workspace);submitted.drafts[0].status='Submitted';submitted.drafts[0].applicationPlan={...(submitted.drafts[0].applicationPlan || {}),nextAction:'',dueDate:'',followUpDate:'',submittedOn:'',interviewDate:''};
 const second=await saveCareerWorkspace(globalThis.__careerTestDB,submitted,first.revision,'2026-10-23T02:00:00.000Z');assert.ok(second);
 assert.equal(second.workspace.drafts[0].submissionSnapshots.at(-1).submittedOn,'2026-10-22');
 assert.equal(second.workspace.drafts[0].submissionSnapshots.length,2);
});

test('submission history refuses a new record at its bound without deleting prior fingerprints',async()=>{
 const current=await (await GET()).json();const stored=structuredClone(current.workspace);stored.drafts[0].status='In review';
 stored.drafts[0].submissionSnapshots=Array.from({length:100},(_,index)=>({id:`submission-${index}`,capturedAt:'2026-10-22T20:00:00.000Z',workspaceRevision:Math.max(1,index+1),fingerprintVersion:'sha256-utf8-v1',resumeHash:index.toString(16).padStart(64,'0'),resumeWordCount:index,submittedOn:'2026-10-22'}));
 db.prepare('UPDATE career_revisions SET data=? WHERE revision=?').run(JSON.stringify(stored),current.revision);
 const proposal=structuredClone((await (await GET()).json()).workspace);proposal.drafts[0].status='Submitted';
 await assert.rejects(()=>saveCareerWorkspace(globalThis.__careerTestDB,proposal,current.revision,'2026-10-23T02:00:00.000Z'),/submission-record limit/);
 const unchanged=await (await GET()).json();assert.equal(unchanged.revision,current.revision);assert.equal(unchanged.workspace.drafts[0].submissionSnapshots.length,100);
});

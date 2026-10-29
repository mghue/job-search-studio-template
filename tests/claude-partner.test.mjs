import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const root=new URL('../',import.meta.url);
const compile=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const source=p=>readFileSync(new URL(p,root),'utf8');
const zod=JSON.stringify(import.meta.resolve('zod'));
const career=compile(source('lib/career.ts').replace('"zod"',zod));
const helpers=compile(source('lib/claude-resume.ts').replace('"zod"',zod));
const partner=compile(source('lib/claude-partner.ts').replace('"zod"',zod).replace('"./claude-resume"',JSON.stringify(helpers)));
const {emptyWorkspace}=await import(career);
const {applyClaudeResume,isPartnerTarget,retrievedSearchUrls,canonicalSearchJobUrl}=await import(partner);
const resume='EXAMPLE CANDIDATE\ncandidate@example.test\n202-555-0100\nPROFESSIONAL EXPERIENCE\nEmployer\nSupport Engineer\nJuly 2018 - April 2022\n- Supported conferencing.\nTECHNICAL SKILLS\nDante/network redundancy.\nCERTIFICATIONS & TECHNICAL TRAINING\nAVIXA: Certified Technology Specialist (CTS).\nEDUCATION\nBachelor of Science';
const draft=(id,company,extra={})=>({id,company,name:id,role:'AV Engineer',leadId:'',url:'https://jobs.ashbyhq.com/openai/id',status:'In review',resume,letter:'Letter untouched',notes:'Notes untouched',jobDescription:'Full employer posting with required qualifications.',jobDescriptionKind:'Full posting',...extra});
const w=()=>({...structuredClone(emptyWorkspace),entries:[{id:'confirmed',category:'Skills',title:'Skills',body:'AV and AI-assisted work',status:'User confirmed',pendingRecalculation:true,evidence:'User confirmed',tags:[],sourceIds:[]}],drafts:[draft('reviewed-reference','OpenAI',{status:'Ready to apply'}),draft('anthropic','Anthropic'),draft('other','Other'),draft('submitted','OpenAI',{status:'Submitted'}),draft('empty','OpenAI',{resume:''})]});
const proposal=()=>({analysis:'Claude created a tailored draft.',resume:resume.replace('- Supported conferencing.','- Supported executive conferencing and documented troubleshooting.'),remainingGaps:['Availability needs confirmation.'],evidenceIds:['confirmed']});
test('generation is restricted to unsubmitted target companies and does not mutate wiki or unrelated documents',()=>{
 const original=w(),before=structuredClone(original);
 assert.deepEqual(original.drafts.filter(isPartnerTarget).map(d=>d.id),['reviewed-reference','anthropic','empty']);
 const next=applyClaudeResume(original,'empty',proposal(),'claude-test','2026-10-09T20:00:00.000Z');
 assert.deepEqual(original,before);assert.deepEqual(next.entries,original.entries);
 assert.deepEqual(next.drafts.filter(d=>d.id!=='empty'),original.drafts.filter(d=>d.id!=='empty'));
 const changed=next.drafts.find(d=>d.id==='empty');assert.equal(changed.status,'In review');assert.equal(changed.claudeReview.model,'claude-test');assert.equal(changed.letter,'Letter untouched');assert.equal(changed.notes,'Notes untouched');
 for(const id of ['other','submitted'])assert.throws(()=>applyClaudeResume(original,id,proposal(),'claude-test','2026-10-09T20:00:00.000Z'),/unsubmitted/);
 assert.throws(()=>applyClaudeResume(original,'anthropic',{...proposal(),resume:proposal().resume.replace('July 2018','July 2017')},'claude-test','2026-10-09T20:00:00.000Z'),/July 2018/);
});
test('source URLs must come from actual search result blocks, not arbitrary text or model tool inputs',()=>{
 assert.deepEqual([...retrievedSearchUrls([{type:'text',text:'https://invented.test'},{type:'tool_use',input:{url:'https://invented.test'}},{type:'web_search_tool_result',content:[{type:'web_search_result',url:'https://jobs.ashbyhq.com/openai/real#fragment'},{type:'web_search_tool_result_error',error_code:'max_uses_exceeded'}]}])],['https://jobs.ashbyhq.com/openai/real']);
 assert.equal(canonicalSearchJobUrl('https://jobs.ashbyhq.com/openai/real/application'),'https://jobs.ashbyhq.com/openai/real');
 assert.equal(canonicalSearchJobUrl('https://other.test/openai/real/application'),'https://other.test/openai/real/application');
});
globalThis.__partnerEnv={ANTHROPIC_API_KEY:'test-secret',ANTHROPIC_WORKSPACE_ID:'wrkspc_test'};
let stored={revision:10,data:JSON.stringify(w())};let changes=1;let writes=[];let existing=[];
globalThis.__partnerDb={prepare(sql){return {args:[],bind(...args){this.args=args;return this},async first(){if(sql.includes('search_profiles'))return {locations:'California',target_roles:'Senior AV',headline:'AV leader',strengths:'AV',notes:''};return stored},async all(){return {results:existing}},async run(){writes.push({sql,args:this.args});return {meta:{changes}}}}}};
const cf=compile('export const env=globalThis.__partnerEnv;');
const db=compile('export function database(){return globalThis.__partnerDb}; export function normalizeUrl(raw){try{const u=new URL(raw);if(!["https:","http:"].includes(u.protocol))return null;u.hash="";return u.href;}catch{return null}}');
const api=compile(source('lib/claude-api.ts').replace('"cloudflare:workers"',JSON.stringify(cf)));
const responseStream=compile(source('lib/response-stream.ts'));
const postedPay=compile(source('lib/posted-pay.ts'));
const careerStorage=compile('export async function loadCareerWorkspace(db){const row=await db.prepare("SELECT revision, data FROM career_revisions ORDER BY revision DESC LIMIT 1").first();return row?{workspace:JSON.parse(row.data),revision:row.revision,updatedAt:null}:{workspace:{drafts:[]},revision:0,updatedAt:null}} export async function saveCareerWorkspace(db,workspace,revision,now){const result=await db.prepare("INSERT INTO career_revisions (revision, data, updated_at) SELECT ?, ?, ? WHERE COALESCE((SELECT MAX(revision) FROM career_revisions), 0) = ?").bind(revision+1,JSON.stringify(workspace),now,revision).run();return result.meta.changes?{revision:revision+1,updatedAt:now}:null}');
const batch=compile(source('app/api/claude/resume/batch/route.ts').replace('async function handlePOST(', 'export async function legacyPOST(').replace('"zod"',zod).replace('"../../../../../lib/response-stream"',JSON.stringify(responseStream)).replace('"../../../../../lib/posted-pay"',JSON.stringify(postedPay)).replace('"../../../../../lib/job-data"',JSON.stringify(db)).replace('"../../../../../lib/career"',JSON.stringify(career)).replace('"../../../../../lib/claude-api"',JSON.stringify(api)).replace('"../../../../../lib/claude-resume"',JSON.stringify(helpers)).replace('"../../../../../lib/claude-partner"',JSON.stringify(partner)).replace('"../../../../../lib/career-storage"',JSON.stringify(careerStorage)));
const {legacyPOST:generate}=await import(batch);
const req=(body={},headers={})=>new Request('https://studio.test/api/claude/resume/batch',{method:'POST',headers:{'Content-Type':'application/json','oai-authenticated-user-id':'owner',Origin:'https://studio.test',...headers},body:JSON.stringify({draftId:'anthropic',revision:10,model:'claude-test',...body})});
const nativeFetch=globalThis.fetch;let calls=[];let toolInput;
function mockResume(){calls=[];writes=[];changes=1;stored={revision:10,data:JSON.stringify(w())};toolInput=proposal();globalThis.fetch=async(url,options)=>{calls.push({url,options});return url.includes('/models')?Response.json({data:[{id:'claude-test',display_name:'Claude'}]}):Response.json({stop_reason:'tool_use',content:[{type:'tool_use',name:'propose_resume',input:toolInput}]});};}
test('batch checks identity, origin, target scope, complete posting and current revision before API generation',async()=>{
 mockResume();try{
  assert.equal((await generate(req({}, {'oai-authenticated-user-id':''}))).status,401);
  assert.equal((await generate(req({}, {Origin:'https://evil.test'}))).status,403);
  assert.equal((await generate(req({draftId:'other'}))).status,400);
  assert.equal((await generate(req({draftId:'submitted'}))).status,400);
  assert.equal((await generate(req({revision:9}))).status,409);
  const workspace=w();workspace.drafts[1].jobDescriptionKind='Saved summary / unverified';stored.data=JSON.stringify(workspace);
  assert.equal((await generate(req())).status,400);assert.equal(calls.length,0);assert.equal(writes.length,0);
 }finally{globalThis.fetch=nativeFetch;}
});
test('Claude-generated draft gets a new atomic revision and model provenance; race and invalid facts cannot overwrite data',async()=>{
 mockResume();try{
  const response=await generate(req());assert.equal(response.status,200);const result=await response.json();assert.equal(result.revision,11);assert.equal(result.status,'In review');
  assert.equal(writes.length,1);assert.match(writes[0].sql,/COALESCE/);assert.equal(writes[0].args[3],10);
  const saved=JSON.parse(writes[0].args[1]);assert.equal(saved.drafts[1].resume,proposal().resume);assert.equal(saved.drafts[1].claudeReview.model,'claude-test');assert.deepEqual(saved.drafts[2],w().drafts[2]);assert.deepEqual(saved.entries,w().entries);
  const payload=JSON.parse(calls[1].options.body);assert.match(payload.messages[0].content,/OWNER-REVIEWED STRUCTURE REFERENCE/);assert.match(payload.system,/AI-assisted/);assert.doesNotMatch(writes[0].args[1],/test-secret/);
  writes=[];changes=0;assert.equal((await generate(req())).status,409);
  writes=[];changes=1;toolInput={...proposal(),evidenceIds:['invented']};assert.equal((await generate(req())).status,422);assert.equal(writes.length,0);
 }finally{globalThis.fetch=nativeFetch;}
});
const posting=compile('export async function readPublicEmployerPage(url){return {url,text:"Public board (https://jobs.jobvite.com/pinnaclelive/job/current)"}};export async function importJobPosting(url){if(url.includes("unavailable"))throw new Error("unavailable");return {text:"Full job",posting:{title:url.includes("mismatch")?"Different title":"AV Engineer",location:"San Francisco, CA",payRange:"$150,000 - $180,000",sourceUrl:url}}}');
const search=compile(source('app/api/claude/search/route.ts').replace('async function handlePOST(', 'export async function legacyPOST(').replace('"../../../../lib/response-stream"',JSON.stringify(responseStream)).replace('"zod"',zod).replace('"../../../../lib/job-data"',JSON.stringify(db)).replace('"../../../../lib/career"',JSON.stringify(career)).replace('"../../../../lib/claude-api"',JSON.stringify(api)).replace('"../../../../lib/claude-resume"',JSON.stringify(helpers)).replace('"../../../../lib/claude-partner"',JSON.stringify(partner)).replace('"../../../../lib/job-posting"',JSON.stringify(posting)).replace('"../../../../lib/career-storage"',JSON.stringify(careerStorage)));
const {legacyPOST:searchJobs}=await import(search);
test('live search deduplicates, rejects uncited or mismatched postings and uses employer-posted pay',async()=>{
 writes=[];changes=1;existing=[{url:'https://jobs.ashbyhq.com/openai/duplicate',company:'OpenAI',title:'AV Engineer',stage:'New'}];
 const urls=['good','duplicate','mismatch','unavailable'];
 globalThis.fetch=async(url,options)=>url.includes('/models')?Response.json({data:[{id:'claude-test',display_name:'Claude'}]}):Response.json({content:[{type:'web_search_tool_result',content:urls.map(id=>({type:'web_search_result',url:'https://jobs.ashbyhq.com/openai/'+id}))},{type:'tool_use',name:'report_jobs',input:{summary:'Live results',jobs:[...urls,'invented'].map(id=>({url:'https://jobs.ashbyhq.com/openai/'+id,company:'OpenAI',title:'AV Engineer',fit:'AV experience',gaps:'Confirm requirements'}))}}],stop_reason:'tool_use'});
 try{const request=new Request('https://studio.test/api/claude/search',{method:'POST',headers:{'oai-authenticated-user-id':'owner',Origin:'https://studio.test','Content-Type':'application/json'},body:JSON.stringify({model:'claude-test',instruction:''})});const response=await searchJobs(request);assert.equal(response.status,200);const result=await response.json();assert.equal(result.leads.length,1);assert.equal(result.skipped.length,4);assert.equal(result.leads[0].pay_range,'$150,000 - $180,000');assert.equal(writes.filter(w=>w.sql.startsWith('INSERT INTO leads')).length,1);assert.equal(writes.find(w=>w.sql.startsWith('INSERT INTO scout_reports')).args[4],1);assert.doesNotMatch(JSON.stringify(result),/test-secret/);}finally{globalThis.fetch=nativeFetch;existing=[];}
});


test('explicit batch generation rejects an overlong Claude draft without changing saved data',async()=>{
 mockResume();toolInput={...proposal(),resume:resume+'\n- Supported '+Array(950).fill('operations').join(' ')};
 try{
  const response=await generate(req());assert.equal(response.status,422);
  assert.match((await response.json()).error,/900 words or fewer/);
  assert.equal(writes.length,0);
 }finally{globalThis.fetch=nativeFetch;}
});


test('all-lead selection includes more than 15 targets and unknown pay but excludes closed/submitted/stale postings',async()=>{
 const {activeResumeLeads,allVerifiedDrafts}=await import(postedPay);const today=new Date().toISOString().slice(0,10),work=w();
 const leads=Array.from({length:18},(_,i)=>({id:'lead-'+i,company:'Example',title:'AV Engineer '+i,pay_range:i%2?'':'$150,000',stage:'New'}));
 work.drafts=leads.map((l,i)=>draft('draft-'+i,l.company,{leadId:l.id,jobPosting:{retrievedAt:today+'T00:00:00.000Z'}}));
 assert.equal(allVerifiedDrafts(leads,work,today).length,18);
 leads[0].stage='Closed';work.drafts[1].status='Submitted';work.drafts[2].jobPosting.retrievedAt='2020-01-01T00:00:00.000Z';work.drafts[3].jobDescriptionKind='Saved summary / unverified';
 assert.equal(activeResumeLeads(leads,work).length,16);
 assert.equal(allVerifiedDrafts(leads,work,today).length,14);
});


test('Claude employer reads continue tool calls and only discovered links reach full-posting verification',async()=>{
 writes=[];changes=1;existing=[];let turn=0;const requests=[];
 globalThis.fetch=async(url,options)=>{
  if(url.includes('/models'))return Response.json({data:[{id:'claude-test',display_name:'Claude'}]});
  requests.push(JSON.parse(options.body));turn++;
  return Response.json({stop_reason:'tool_use',content:turn===1?[
   {type:'tool_use',id:'read-1',name:'read_employer_page',input:{url:'https://jobs.jobvite.com/pinnaclelive'}},
   {type:'tool_use',id:'early-report',name:'report_jobs',input:{summary:'Premature',jobs:[]}}
  ]:[{type:'tool_use',id:'final-report',name:'report_jobs',input:{summary:'Current employer-board result',jobs:['current','invented'].map(id=>({url:'https://jobs.jobvite.com/pinnaclelive/job/'+id,company:'Pinnacle Live',title:'AV Engineer',fit:'Documented AV operations',gaps:'Confirm logistics'}))}}]});
 };
 try{
  const r=await searchJobs(new Request('https://studio.test/api/claude/search',{method:'POST',headers:{'oai-authenticated-user-id':'owner',Origin:'https://studio.test'},body:JSON.stringify({model:'claude-test',instruction:'Read current employer boards'})}));
  const out=await r.json();assert.equal(r.status,200);assert.equal(turn,2);assert.equal(out.leads.length,1);assert.equal(out.skipped.length,1);assert.match(out.skipped[0].reason,/not returned/);
  const replies=requests[1].messages[2].content;assert.deepEqual(replies.map(x=>x.tool_use_id),['read-1','early-report']);assert.match(replies[0].content,/pinnaclelive\/job\/current/);
  assert.match(writes.find(x=>x.sql.startsWith('INSERT INTO scout_reports')).args[3],/Model: claude-test/);
 }finally{globalThis.fetch=nativeFetch;existing=[];}
});

test('batch asks Claude once to correct a rejected draft and saves only its validated revision',async()=>{
 mockResume();let messages=0;const originals=[];
 globalThis.fetch=async(url,options)=>{
  if(url.includes('/models'))return Response.json({data:[{id:'claude-test',display_name:'Claude'}]});
  messages++;originals.push(JSON.parse(options.body));
  const input=messages===1?{...proposal(),resume:resume+'\n- Supported '+Array(950).fill('operations').join(' ')}:proposal();
  return Response.json({stop_reason:'tool_use',content:[{type:'tool_use',name:'propose_resume',input}],usage:{input_tokens:123,output_tokens:456}});
 };
 try{
  const r=await generate(req());assert.equal(r.status,200);assert.equal(messages,2);assert.equal(writes.length,1);const out=await r.json();assert.equal(out.status,'In review');
  assert.match(originals[1].messages[0].content,/CLAUDE REVISION REQUIRED/);assert.match(originals[1].messages[0].content,/900 words or fewer/);assert.match(originals[1].messages[0].content,/SOURCE DATA/);
  const saved=JSON.parse(writes[0].args[1]);assert.equal(saved.drafts[1].resume,proposal().resume);assert.equal(saved.drafts[1].claudeReview.model,'claude-test');assert.deepEqual(saved.entries,w().entries);
 }finally{globalThis.fetch=nativeFetch;}
});

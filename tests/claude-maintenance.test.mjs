import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const career=compile(read('lib/career.ts').replace('"zod"',JSON.stringify(import.meta.resolve('zod'))));
const maintenance=compile(read('lib/claude-maintenance.ts').replace("'zod'",JSON.stringify(import.meta.resolve('zod'))).replace("'./career'",JSON.stringify(career)));
const {emptyWorkspace,workspaceSchema}=await import(career);
const {organizeWiki,organizationSchema}=await import(maintenance);
const {annualPayFloor,rankedPayLeads,topVerifiedDrafts}=await import(compile(read('lib/posted-pay.ts')));
test('Opus organization preserves facts, states, sources and applications while validating related evidence',()=>{
 const entry=(id,category)=>({id,category,title:id,body:'Confirmed factual body',evidence:'Original source and caution',status:'Needs confirmation',tags:[],sourceIds:[],pendingRecalculation:true});
 const w={...structuredClone(emptyWorkspace),entries:[entry('skill','Skills'),entry('work','Experience'),entry('historical','Historical reference')]};const before=structuredClone(w);
 const proposal=organizationSchema.parse({summary:'Grouped skills and original work.',changes:[{id:'skill',title:'AI-assisted operational tools',category:'Skills',skillGroup:'AI, automation and software',tags:['AI-assisted'],relatedEntryIds:['work']}]});
 const next=workspaceSchema.parse(organizeWiki(w,proposal));assert.deepEqual(w,before);assert.deepEqual(next.drafts,w.drafts);assert.deepEqual(next.sources,w.sources);
 for(const key of ['id','body','evidence','status','sourceIds','pendingRecalculation'])assert.deepEqual(next.entries[0][key],w.entries[0][key]);
 assert.deepEqual(next.entries[0].relatedEntryIds,['work']);
 assert.throws(()=>organizeWiki(w,{...proposal,changes:[{...proposal.changes[0],relatedEntryIds:['invented']}]}),/Invalid related/);
 assert.throws(()=>organizeWiki(w,{...proposal,changes:[{...proposal.changes[0],id:'historical'}]}),/usable resume evidence/);
 assert.throws(()=>organizeWiki(w,{...proposal,changes:[...proposal.changes,...proposal.changes]}),/duplicate/);
});
test('posted-pay ranking is numeric, excludes unknown currency and submitted/closed leads, and requires fresh full postings',()=>{
 assert.equal(annualPayFloor('$285k - $325k'),285000);assert.equal(annualPayFloor('$184,900.00 - $240,400.00'),184900);assert.equal(annualPayFloor('$60 - $80/hour'),124800);assert.equal(annualPayFloor('$5,000 monthly'),60000);assert.equal(annualPayFloor('$185,000-208,000'),185000);assert.equal(annualPayFloor('144,000 USD - 230,000 USD'),144000);assert.equal(annualPayFloor('CAD $250,000'),null);assert.equal(annualPayFloor('Competitive'),null);
 const l=(id,pay,stage='New')=>({id,company:'Company',title:id,pay_range:pay,stage});
 const leads=[l('a','$150k - $190k'),l('b','$285k - $325k'),l('c','$400k','Closed'),l('d','$500k'),l('e','$100k')];const w={...structuredClone(emptyWorkspace),drafts:[{id:'submitted',leadId:'d',status:'Submitted'},{id:'fresh',leadId:'a',status:'In review',jobDescriptionKind:'Full posting',jobPosting:{retrievedAt:'2026-10-10T01:00:00.000Z'}},{id:'stale',leadId:'b',status:'In review',jobDescriptionKind:'Full posting',jobPosting:{retrievedAt:'2026-10-09T01:00:00.000Z'}}]};
 assert.deepEqual(rankedPayLeads(leads,w).map(l=>l.id),['b','a','e']);assert.deepEqual(topVerifiedDrafts(leads,w,'2026-10-10').map(d=>d.id),['fresh']);assert.deepEqual(topVerifiedDrafts(leads,w,'2026-10-09').map(d=>d.id),['stale']);
});

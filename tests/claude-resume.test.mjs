import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const root=new URL('../',import.meta.url);
const compile=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const zod=JSON.stringify(import.meta.resolve('zod'));
const career=compile(readFileSync(new URL('lib/career.ts',root),'utf8').replace('"zod"',zod));
const helpers=compile(readFileSync(new URL('lib/claude-resume.ts',root),'utf8').replace('"zod"',zod));
const {emptyWorkspace,workspaceSchema}=await import(career);
const {claudeEvidence,claudeContext,claudeProposalSchema,proposalWarnings}=await import(helpers);
const oldResume='EXAMPLE CANDIDATE\ncandidate@example.test\n202-555-0100\n\nPROFESSIONAL EXPERIENCE\nExample University\nTechnical Manager\nApril 2022 - Present\n- Led AV crews.\n\nTECHNICAL SKILLS\nDante/network redundancy.\n\nCERTIFICATIONS & TECHNICAL TRAINING\nAVIXA: Certified Technology Specialist (CTS).\n\nEDUCATION\nBachelor of Science\nExample College';
const entry=(id,status,pendingRecalculation=false,category='Skills')=>({id,title:id,category,body:`${id} scope`,status,pendingRecalculation,evidence:'Owner statement',sourceIds:[],tags:[]});
const workspace=()=>({...structuredClone(emptyWorkspace),entries:[entry('confirmed','User confirmed'),entry('new-answer','User confirmed',true),entry('resume-supported','Resume supported'),entry('excluded','Excluded'),entry('uncertain','Needs confirmation'),entry('historical','Resume supported',false,'Historical reference')],drafts:[{id:'draft',name:'Application',company:'Example',role:'Producer',leadId:'',url:'https://example.com/job',status:'In review',resume:oldResume,letter:'',notes:'Review notes',jobDescription:'Complete employer posting including qualifications',jobDescriptionKind:'Full posting',editRequests:[{id:'open',text:'Keep past tense',status:'Open',createdAt:'2026-10-09T19:00:00.000Z'},{id:'done',text:'Old completed request',status:'Addressed',createdAt:'2026-10-09T19:00:00.000Z'}]}]});
const proposal=()=>({analysis:'Reviewed saved evidence.',resume:oldResume,remainingGaps:['Confirm onsite availability.'],evidenceIds:['confirmed']});

test('context includes eligible and newly confirmed answers but excludes unconfirmed, excluded and historical duties',()=>{
 const w=workspace();w.drafts[0].claudeReview={model:'claude-opus-5-5',createdAt:'2026-10-10T00:00:00.000Z',analysis:'Existing focused review',remainingGaps:['Confirm onsite availability.'],evidenceIds:['confirmed']};const before=structuredClone(w);
 assert.deepEqual(claudeEvidence(w).map(e=>e.id),['confirmed','new-answer','resume-supported']);
 const text=claudeContext(w,w.drafts[0]);
 assert.match(text,/Complete employer posting/);assert.match(text,/Keep past tense/);
 assert.deepEqual(JSON.parse(text).application.savedClaudeReview,w.drafts[0].claudeReview);
 assert.doesNotMatch(text,/excluded scope|uncertain scope|historical scope|Old completed request/);
 assert.deepEqual(w,before);
});
test('proposal validation checks evidence provenance and protected resume lines',()=>{
 const w=workspace();const d=w.drafts[0];
 assert.deepEqual(proposalWarnings(proposal(),d,w,'rewrite'),[]);
 assert.throws(()=>proposalWarnings({...proposal(),evidenceIds:['excluded']},d,w,'rewrite'),/outside the supplied wiki/);
 assert.throws(()=>proposalWarnings({...proposal(),resume:''},d,w,'rewrite'),/complete resume/);
 const warnings=proposalWarnings({...proposal(),resume:oldResume.replace('April 2022 - Present','April 2021 - Present').replace('Certified Technology Specialist (CTS)','CTS-D')+'\n- Manage venues.\ncompany | title'},d,w,'rewrite');
 assert(warnings.some(w=>w.includes('April 2022')));assert(warnings.some(w=>w.includes('Certified Technology Specialist')));assert(warnings.some(w=>w.includes('pipes')));
 assert.equal(claudeProposalSchema.safeParse({...proposal(),analysis:''}).success,false);
});
test('saved Claude feedback round-trips through the career schema',()=>{
 const w=workspace();w.drafts[0].claudeReview={model:'claude-test',createdAt:'2026-10-09T19:00:00.000Z',analysis:'Feedback',remainingGaps:['Gap'],evidenceIds:['confirmed']};
 assert.deepEqual(workspaceSchema.parse(w),w);
});

// Public paid endpoints are retired. Their no-network behavior is covered in dot-workflow.test.mjs.

globalThis.__claudeEnv={};
const cf=compile('export const env=globalThis.__claudeEnv;');
const api=compile(readFileSync(new URL('lib/claude-api.ts',root),'utf8').replace('"cloudflare:workers"',JSON.stringify(cf)));
test('overlong rewrites cannot pass application validation while protected facts remain intact',()=>{
 const w=workspace();const verbose={...proposal(),resume:oldResume+'\n- Supported '+Array(950).fill('operations').join(' ')};
 const warnings=proposalWarnings(verbose,w.drafts[0],w,'rewrite');
 assert(warnings.some(w=>w.includes('900 words or fewer')));
 assert(!warnings.some(w=>w.includes('changed or missing')));
 assert.deepEqual(proposalWarnings({...verbose,resume:''},w.drafts[0],w,'review'),[]);
});
test('resume default uses live Sonnet independently of global Opus and validates overrides',async()=>{
 const {claudeResumeModel}=await import(api);
 const models=[{id:'claude-opus-5-5',name:'Claude Opus 5.5'},{id:'claude-sonnet-5-5',name:'Claude Sonnet 5.5'}];
 globalThis.__claudeEnv.ANTHROPIC_MODEL='claude-opus-5-5';
 try{
  assert.equal(claudeResumeModel(models),'claude-sonnet-5-5');
  globalThis.__claudeEnv.ANTHROPIC_RESUME_MODEL='claude-unavailable';
  assert.equal(claudeResumeModel(models),'claude-sonnet-5-5');
  globalThis.__claudeEnv.ANTHROPIC_RESUME_MODEL='claude-opus-5-5';
  assert.equal(claudeResumeModel(models),'claude-opus-5-5');
  assert.equal(claudeResumeModel([]),'');
 }finally{delete globalThis.__claudeEnv.ANTHROPIC_MODEL;delete globalThis.__claudeEnv.ANTHROPIC_RESUME_MODEL;}
});


test('resume effort is bounded on Sonnet 5.5 without breaking older model requests',async()=>{
 const {claudeResumeOptions}=await import(api);
 assert.deepEqual(claudeResumeOptions('claude-sonnet-5-5'),{output_config:{effort:'medium'}});
 assert.deepEqual(claudeResumeOptions('claude-haiku-4-5-20251001'),{});
 assert.deepEqual(claudeResumeOptions('claude-test'),{});
});

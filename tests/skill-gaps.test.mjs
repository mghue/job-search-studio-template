import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const urls=new Map();
function compile(name){
 if(urls.has(name))return urls.get(name);
 let source=ts.transpileModule(readFileSync(new URL(`../lib/${name}.ts`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 source=source.replace(/from "\.\/([^"\n]+)"/g,(_,dependency)=>`from ${JSON.stringify(compile(dependency))}`);
 const url='data:text/javascript;base64,'+Buffer.from(source).toString('base64');urls.set(name,url);return url;
}
const {buildSkillGaps,saveGapEvidence,skillResumePreview,applySkillToResumes}=await import(compile('skill-gaps'));
const entry=(id,title,body,status='User confirmed')=>({id,title,body,status,category:'Skills',evidence:'Owner confirmed',tags:[],sourceIds:[]});
const draft=(id,posting,resume='Example Candidate\nSummary\nAV leader\nSkills\n- Dante\n\nExperience\n- Managed systems.')=>({id,name:id,company:id,role:'AV Engineer',leadId:id,url:`https://example.com/${id}`,status:'Working draft',resume,letter:'Preserve letter',notes:'Keep notes',jobDescription:posting,jobDescriptionKind:'Full posting',requirements:[]});
const fixture=()=>({profile:{name:'Example Candidate',email:'',phone:'',location:'',linkedin:'',headline:'',summary:''},sources:[],entries:[entry('dante','Dante','Configured Dante routing.')],drafts:[draft('a','Requirements\nExperience with Q-SYS and Dante.'),draft('b','Preferred qualifications\nFamiliarity with Q SYS and Lua.'),draft('closed','AutoCAD experience required.')]});
const leads=[{id:'a',stage:'New'},{id:'b',stage:'Shortlist'},{id:'closed',stage:'Closed'}];
test('deduplicates aliases across jobs, ranks recurrence and excludes closed leads',()=>{
 const w=fixture(), rows=buildSkillGaps(w,leads);
 assert.equal(rows[0].term.id,'qsys');assert.equal(rows[0].occurrences.length,2);assert.equal(rows[0].status,'Missing from wiki');
 assert.equal(rows.find(r=>r.term.id==='autocad'),undefined);
 assert.ok(buildSkillGaps(w,leads,true).find(r=>r.term.id==='autocad'));
 assert.equal(rows.find(r=>r.term.id==='dante').status,'Documented');
 assert.equal(rows[0].occurrences[0].importance,'Required');assert.equal(rows[0].occurrences[1].importance,'Preferred');
});
test('unconfirmed or excluded evidence does not close a gap and summaries stay labeled',()=>{
 const w=fixture();w.entries.push(entry('lua','Lua','Used Lua','Needs confirmation'));w.entries.push(entry('q','Q-SYS','Used Q-SYS','Excluded'));w.drafts[1].jobDescriptionKind='Saved summary / unverified';
 const rows=buildSkillGaps(w,leads);assert.equal(rows.find(r=>r.term.id==='lua').status,'Missing from wiki');assert.equal(rows[0].status,'Missing from wiki');assert.equal(rows[0].occurrences[1].full,false);
});
test('saving evidence leaves matching, draft status, documents and revision requests unchanged',()=>{
 const w=fixture();w.drafts.push({...draft('submitted','Q-SYS'),status:'Submitted'});const before=structuredClone(w);const row=buildSkillGaps(w,leads).find(r=>r.term.id==='qsys');
 const next=saveGapEvidence(w,row,'I configured Q-SYS audio routing at Example University.',true,'2026-10-08T18:00:00.000Z');
 assert.deepEqual(w,before);assert.equal(next.entries.at(-1).category,'Skills');assert.equal(next.entries.at(-1).status,'User confirmed');assert.match(next.entries.at(-1).evidence,/2026-10-08/);
 assert.equal(next.drafts,w.drafts);assert.equal(next.entries.at(-1).pendingRecalculation,true);
 assert.equal(buildSkillGaps(JSON.parse(JSON.stringify(next)),leads).find(r=>r.term.id==='qsys').status,'Missing from wiki');assert.equal(next.drafts[0].requirements.length,0);
 assert.throws(()=>saveGapEvidence(w,row,'Used Q-SYS in meetings',false),/Confirm/);
});
test('exact preview wording is applied only to selected relevant resumes; duplicate insertions blocked',()=>{
 const w=fixture();const row=buildSkillGaps(w,leads)[0];const added=saveGapEvidence(w,row,'Configured Q-SYS audio routing at Example University.',true);const e=added.entries.at(-1);assert.throws(()=>skillResumePreview(added.drafts[0],row.term,e),/documented/);e.pendingRecalculation=false;const preview=skillResumePreview(added.drafts[0],row.term,e);
 assert.ok(preview.resume.includes('- Dante\n- Q-SYS: Configured Q-SYS audio routing at Example University.\n\nExperience'));
 const next=applySkillToResumes(added,row,e.id,['a']);assert.equal(next.drafts[0].resume,preview.resume);assert.equal(next.drafts[0].editRequests,undefined);assert.equal(next.drafts[0].letter,'Preserve letter');assert.equal(next.drafts[1],added.drafts[1]);
 assert.throws(()=>applySkillToResumes(next,row,e.id,['a']),/already mentions/);assert.throws(()=>applySkillToResumes(next,row,e.id,['closed']),/not mentioned/);
});
test('requires full posting and an existing draft; never updates submitted resumes',()=>{
 const w=fixture(),r=buildSkillGaps(w,leads)[0],e=entry('q','Q-SYS','Configured Q-SYS routing.');
 for(const [change,message] of [[{status:'Submitted'},/Submitted/],[{jobDescriptionKind:'Saved summary \/ unverified'},/full posting/],[{resume:''},/Create a resume/]])assert.throws(()=>skillResumePreview({...w.drafts[0],...change},r.term,e),message);
});
test('custom terms beyond the first 20 are scanned and arbitrary notes are not qualifications',()=>{
 const w=fixture();w.gapTerms=Array.from({length:30},(_,i)=>`Custom tool ${i}`);w.drafts[0].jobDescription+='\nCustom tool 29 required.';w.drafts[0].notes='UnicornDB required';
 const rows=buildSkillGaps(w,leads);assert.ok(rows.find(r=>r.term.label==='Custom tool 29'));assert.equal(rows.find(r=>r.term.label==='UnicornDB'),undefined);
});
test('saving skills is independent of the draft request limit and keeps earlier requests intact',()=>{
 const w=fixture(),r=buildSkillGaps(w,leads)[0];w.drafts[0].editRequests=Array.from({length:30},(_,i)=>({id:`req${i}`,text:'Existing',status:'Open',createdAt:'2026-10-08T18:00:00.000Z'}));const before=structuredClone(w);
 const next=saveGapEvidence(w,r,'I configured Q-SYS audio routing.',true);assert.equal(next.entries.length,w.entries.length+1);assert.equal(next.drafts,w.drafts);assert.deepEqual(w,before);
});

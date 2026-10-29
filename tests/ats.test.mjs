import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const compile=path=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const url=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const skillsUrl=url(compile('../lib/skill-overlap.ts'));
const {compareSkills}=await import(skillsUrl);
const {parseResumeText,cleanAtsText,atsAudit,atsRevisionPlan}=await import(url(compile('../lib/ats.ts').replace('"./skill-overlap"',JSON.stringify(skillsUrl))));
const profile={name:'Example Candidate'};
const draft={id:'draft-1',company:'Example',role:'AV Manager',resume:'Example Candidate\ncandidate@example.test\nExperience\nExample University\nTechnical Manager\nApril 2022 – Present\n- Configured Dante routing.',jobDescription:'Required: Dante, Lua.\nPreferred: CTS-D.',jobDescriptionKind:'Full posting',requirements:[{id:'dante',text:'Dante required',importance:'Required',match:'Supported',evidenceIds:['e1'],note:''},{id:'lua',text:'Lua required',importance:'Required',match:'Gap',evidenceIds:[],note:''},{id:'cts',text:'CTS-D preferred',importance:'Preferred',match:'Unreviewed',evidenceIds:[],note:''}]};
test('local parser preserves reading order, years and recognized sections',()=>{
 const parsed=parseResumeText(draft.resume,profile);
 assert.equal(parsed.name,profile.name);
 assert.deepEqual(parsed.emails,['candidate@example.test']);
 assert.deepEqual(parsed.dates,['2022']);
 assert.deepEqual(parsed.sections.map(s=>s.heading),['Contact / introduction','Experience']);
 assert.match(parsed.sections[1].text,/Technical Manager/);
 assert.deepEqual(parseResumeText('Experience\nSkills\nDante',profile).sections.map(s=>s.heading),['Experience','Skills']);
});
test('cleanup is selective, retains facts and does not silently flatten tables',()=>{
 const original='**PROFESSIONAL EXPERIENCE**\n• Managed $2,000,000 in AV revenue.\n2025 – Present\nEmployer | Title | Dates';
 const cleaned=cleanAtsText(original,['headings','bullets','spacing']);
 assert.equal(cleaned.text,'Experience\n- Managed $2,000,000 in AV revenue.\n2025 – Present\nEmployer | Title | Dates');
 assert.equal(cleaned.changes.length,2);
 assert.equal(cleanAtsText(original,[]).text,original);
 assert.equal(cleanAtsText(cleaned.text,['headings','bullets','spacing']).changes.length,0);
});
test('required evidence review is distinct from keyword presence',()=>{
 const aud=atsAudit(draft,profile,compareSkills(draft.resume,draft.jobDescription),[]);
 assert.equal(aud.required.length,2);
 assert.deepEqual(aud.unresolved.map(r=>r.id),['lua']);
 assert.equal(aud.rows.find(r=>r.term.id==='lua').importance,'Required');
 assert.equal(aud.rows.find(r=>r.term.id==='cts-d').importance,'Preferred');
 assert.equal(aud.rows.find(r=>r.term.id==='lua').evidence.length,0);
 const changed={...draft,resume:draft.resume+'\nLua'};
 const second=atsAudit(changed,profile,compareSkills(changed.resume,changed.jobDescription),[]);
 assert.equal(second.unresolved.length,1);
});
test('audit catches risky text and suppresses an empty-resume score',()=>{
 assert.equal(atsAudit({...draft,resume:''},profile,[],[]).score,null);
 const aud=atsAudit({...draft,resume:draft.resume+'\nEmployer | Role | Year\n[insert metric]\n\uFFFD'},profile,[],[]);
 for(const id of ['columns','placeholders','characters'])assert.equal(aud.checks.find(c=>c.id===id).passed,false);
 assert.equal(aud.checks.find(c=>c.id==='dates').passed,true);
});
test('optimization plan refuses summary-based tailoring and excludes uncertain evidence',()=>{
 const d={...draft,jobDescriptionKind:'Saved summary / unverified'};
 const aud=atsAudit(d,profile,compareSkills(d.resume,d.jobDescription),[{id:'unconfirmed',title:'Lua',body:'Lua scripting',status:'Needs confirmation'}]);
 const plan=atsRevisionPlan(d,aud);
 assert.match(plan,/Import and confirm the full employer posting/);
 assert.match(plan,/No matching usable wiki entry/);
 assert.doesNotMatch(plan,/unconfirmed/);
 assert.ok(plan.length<=4000);
});

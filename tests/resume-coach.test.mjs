import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const transpile = path => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const url = code => 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const skillsUrl = url(transpile('../lib/skill-overlap.ts'));
const coachUrl = url(transpile('../lib/resume-coach.ts').replace('"./skill-overlap"',JSON.stringify(skillsUrl)));
const { analyzeResume, replaceResumeBullet, evidenceForMissingSkills, bulletChecks } = await import(coachUrl);
const { compareSkills } = await import(skillsUrl);
test('replacing repeated bullets changes only the selected line and rejects stale edits',()=>{
 const resume='Experience\n- Managed AV events.\n- Managed AV events.';
 assert.equal(replaceResumeBullet(resume,2,'- Managed AV events.','Delivered live events.'),'Experience\n- Managed AV events.\n- Delivered live events.');
 assert.throws(()=>replaceResumeBullet(resume,2,'- Old line.','New text'),/changed/);
 assert.throws(()=>replaceResumeBullet(resume,1,'- Managed AV events.','Line one\nLine two'),/one bullet/);
 assert.throws(()=>replaceResumeBullet(resume,1,'- Managed AV events.',''),/one bullet/);
});
test('career suggestions exclude uncertain, excluded and negated experience',()=>{
 const comparison=compareSkills('Supported events','Lua scripting; Dante routing');
 const entry=(id,body,status)=>({id,title:'Technical work',body,status,evidence:'Source',sourceIds:[],tags:[],category:'Skills'});
 const rows=evidenceForMissingSkills(comparison,[entry('confirmed','Configured Dante networks','User confirmed'),entry('unverified','Lua scripting','Needs confirmation'),entry('excluded','Lua scripting','Excluded'),entry('negative','No Lua experience','User confirmed')]);
 assert.deepEqual(rows.find(r=>r.term.id==='dante').entries.map(e=>e.id),['confirmed']);
 assert.equal(rows.find(r=>r.term.id==='lua').entries.length,0);
});
test('empty resume has no score; impact can be qualitative; placeholders fail the check',()=>{
 assert.equal(analyzeResume('').score,null);
 assert.equal(bulletChecks('Standardized AV event workflows across conference venues.')[2].passed,true);
 assert.equal(analyzeResume('Experience\n- Managed [insert metric] events.').checks.find(c=>c.label==='No unfinished placeholders').passed,false);
});

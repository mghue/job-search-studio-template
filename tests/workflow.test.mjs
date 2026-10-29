import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const compile=path=>ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const url=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const {patchApplication,reconcileEvidence,applicationReadiness,applicationPriorities,resumePostingBasisStatus,confirmManualResumeBasis}=await import(url(compile('../lib/career-workflow.ts')));
const {extractRequirementCandidates,appendRequirements}=await import(url(compile('../lib/requirement-extraction.ts')));
const skills=url(compile('../lib/skill-overlap.ts'));
const ats=url(compile('../lib/ats.ts').replace('"./skill-overlap"',JSON.stringify(skills)));
const {replaceSummary,summaryBlock}=await import(url(compile('../lib/document-edit.ts').replace('"./ats"',JSON.stringify(ats))));
const {contentDiagnostics}=await import(url(compile('../lib/resume-coach.ts').replace('"./skill-overlap"',JSON.stringify(skills))));
const requirement={id:'r',text:'Configure Dante systems',importance:'Required',match:'Supported',evidenceIds:['e'],note:'Confirmed project'};
const draft={id:'d',name:'Role',company:'Example',role:'AV Manager',leadId:'lead',url:'https://example.test/job',resume:'Example Candidate\nExperience\n- Configured Dante.',letter:'',notes:'',jobDescription:'Original posting',jobDescriptionKind:'Full posting',jobPosting:{hash:'a'.repeat(64)},status:'In review',requirements:[requirement]};
test('posting edits invalidate assessments and stale capture without mutating the source',()=>{
 const edited=patchApplication(draft,{jobDescription:'New posting'});
 assert.equal(edited.requirements[0].match,'Unreviewed');
 assert.equal(edited.jobPosting,undefined);assert.equal(edited.jobDescriptionKind,'Saved summary / unverified');
 assert.deepEqual(edited.requirements[0].evidenceIds,['e']);assert.equal(draft.requirements[0].match,'Supported');
 const imported=patchApplication(draft,{jobDescription:'New complete posting',jobPosting:{hash:'b'.repeat(64)},jobDescriptionKind:'Full posting'});
 assert.equal(imported.jobDescriptionKind,'Full posting');assert.equal(imported.jobPosting.hash,'b'.repeat(64));
 assert.equal(patchApplication(draft,{notes:'Review this'}).requirements[0].match,'Supported');
});
test('evidence status changes reset only assessments that lose all usable evidence',()=>{
 const workspace={entries:[{id:'e',category:'Skills',status:'Needs confirmation'},{id:'e2',category:'Skills',status:'User confirmed'}],drafts:[{...draft,requirements:[requirement,{...requirement,id:'r2',evidenceIds:['e','e2']}]}]};
 const result=reconcileEvidence(workspace);
 assert.equal(result.drafts[0].requirements[0].match,'Unreviewed');
 assert.equal(result.drafts[0].requirements[1].match,'Supported');
 assert.equal(workspace.drafts[0].requirements[0].match,'Supported');
 assert.equal(reconcileEvidence({...workspace,entries:[{id:'e2',category:'Historical reference',status:'User confirmed'}]}).drafts[0].requirements[1].match,'Unreviewed');
 assert.equal(reconcileEvidence({...workspace,entries:[{id:'e2',category:'Skills',status:'User confirmed',pendingRecalculation:true}]}).drafts[0].requirements[1].match,'Unreviewed');
});
test('requirement extraction respects required and preferred sections and excludes benefit text',()=>{
 const posting='Minimum qualifications:\n- Configure Dante systems\n- Lead technical teams across multiple venues\nPreferred qualifications:\n- CTS-D certification or equivalent experience\nBenefits:\n- Health insurance and paid vacation';
 const extracted=extractRequirementCandidates(posting,[requirement]);
 assert.equal(extracted.length,2);assert.equal(extracted[0].importance,'Required');assert.equal(extracted[1].importance,'Preferred');
 const result=appendRequirements([requirement],extracted);
 assert.equal(result.added,2);assert.ok(result.requirements.slice(1).every(r=>r.match==='Unreviewed' && !r.evidenceIds.length));
 assert.equal(appendRequirements(result.requirements,extracted).added,0);
 assert.equal(appendRequirements(Array.from({length:50},(_,i)=>({...requirement,id:String(i)})),extracted).added,0);
});
test('summary insertion and replacement preserve employment facts and other sections',()=>{
 const original='Example Candidate\ncandidate@example.test\nExperience\nExample University\n2025 – Present\n- Led AV operations.\nCertifications\nCTS';
 const next=replaceSummary(original,'Senior AV manager with live event experience.');
 assert.equal(summaryBlock(next).text,'Senior AV manager with live event experience.');
 assert.ok(next.endsWith('Experience\nExample University\n2025 – Present\n- Led AV operations.\nCertifications\nCTS'));
 const changed=replaceSummary(next,'AV leadership and systems commissioning.');
 assert.equal(changed.match(/^Summary$/gm).length,1);
 assert.throws(()=>replaceSummary('Contact only','New summary'),/Experience/);
});
test('readiness does not claim a keyword resolves a gap and planning uses supplied dates',()=>{
 const d={...draft,requirements:[{...requirement,match:'Gap'}],applicationPlan:{nextAction:'Review gap',dueDate:'2026-10-07',followUpDate:'2026-10-12',submittedOn:'',interviewDate:''}};
 assert.equal(applicationReadiness(d).gaps,1);
 const priorities=applicationPriorities([d],'2026-10-08');
 assert.equal(priorities[0].overdue,true);assert.equal(priorities[1].overdue,false);
 const edited=patchApplication(d,{resume:'New resume'},'2026-10-08T12:00:00Z');assert.equal(edited.resumeUpdatedAt,'2026-10-08T12:00:00Z');
});
test('content diagnostics identify duplicate text and inconsistent punctuation',()=>{
 const rows=contentDiagnostics('- Led AV operations across five venues.\n- Led AV operations across five venues.\n- Led AV operations across five venues');
 assert.ok(rows.some(r=>r.issues.some(i=>i.startsWith('Duplicates line'))));
 assert.ok(rows.some(r=>r.issues.includes('Punctuation differs from other bullets')));
});

test('changing the employer URL invalidates the captured posting and its review',()=>{
 const edited=patchApplication(draft,{url:'https://example.test/other'});
 assert.equal(edited.jobPosting,undefined);assert.equal(edited.jobDescriptionKind,'Saved summary / unverified');assert.equal(edited.requirements[0].match,'Unreviewed');
});

test('manual resume review records only the current posting basis',()=>{
 const manual={...draft,resumeBasisHash:undefined,claudeReview:undefined};
 assert.equal(resumePostingBasisStatus(manual),'unconfirmed');
 const confirmation=confirmManualResumeBasis(manual);
 assert.deepEqual(confirmation,{resumeBasisHash:'a'.repeat(64),status:'In review'});
 assert.equal(Object.hasOwn(confirmation,'claudeReview'),false);
 assert.equal(resumePostingBasisStatus({...manual,...confirmation}),'current');
});

test('posting-basis status distinguishes stale and missing posting evidence',()=>{
 assert.equal(resumePostingBasisStatus({...draft,resumeBasisHash:'b'.repeat(64)}),'stale');
 assert.equal(resumePostingBasisStatus({...draft,jobPosting:undefined}),'missing-posting');
 assert.throws(()=>confirmManualResumeBasis({...draft,resume:''}),/Add resume text/);
 assert.throws(()=>confirmManualResumeBasis({...draft,jobPosting:undefined}),/Confirm the full posting/);
});

test('manual resume edits clear old provenance without inventing a model review',()=>{
 const reviewed={...draft,resumeBasisHash:'a'.repeat(64),claudeReview:{model:'claude-test',createdAt:'2026-10-08T12:00:00.000Z',analysis:'Old review',remainingGaps:[],evidenceIds:[]}};
 const manual=patchApplication(reviewed,{resume:'Manually replaced resume'},'2026-10-09T12:00:00.000Z');
 assert.equal(manual.resumeBasisHash,undefined);
 assert.equal(manual.claudeReview,undefined);
 const generated=patchApplication(reviewed,{resume:'Accepted proposal',resumeBasisHash:'a'.repeat(64),claudeReview:reviewed.claudeReview},'2026-10-09T12:00:00.000Z');
 assert.equal(generated.resumeBasisHash,'a'.repeat(64));
 assert.equal(generated.claudeReview.model,'claude-test');
});

test('standardized headings render as semantic headings with safe source text',async()=>{
 const compileReact=source=>url(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText.replaceAll('"react/jsx-runtime"',JSON.stringify(import.meta.resolve('react/jsx-runtime'))));
 const highlights=compileReact(readFileSync(new URL('../components/skill-highlights.tsx',import.meta.url),'utf8').replace('"../lib/skill-overlap"',JSON.stringify(skills)));
 const source=readFileSync(new URL('../components/career-requirements.tsx',import.meta.url),'utf8');
 const previewCode='import {SkillHighlights} from '+JSON.stringify(highlights)+'; import {highlightsForText} from '+JSON.stringify(skills)+'; import {atsHeading} from '+JSON.stringify(ats)+';\n'+source.slice(source.indexOf('export function CareerDocumentPreview'));
 const {CareerDocumentPreview}=await import(compileReact(previewCode));
 const {createElement}=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');
 const html=renderToStaticMarkup(createElement(CareerDocumentPreview,{candidateName:'Example Candidate',text:'EXAMPLE CANDIDATE\nSummary\nReal experience\nExperience\n- Managed AV events.\nSkills\nDante <img src=x>'}));
 assert.match(html,/<h1>EXAMPLE CANDIDATE<\/h1>/);
 const other=renderToStaticMarkup(createElement(CareerDocumentPreview,{candidateName:'Jamie Sample',text:'JAMIE SAMPLE\nSummary\nVerified experience\nJAMIE SAMPLE\nExperience\n- Delivered a project.'}));
 assert.match(other,/<h1>JAMIE SAMPLE<\/h1>/);assert.match(other,/resume-continuation/);assert.doesNotMatch(other,/EXAMPLE CANDIDATE/);
 const unnamed=renderToStaticMarkup(createElement(CareerDocumentPreview,{text:'Summary\nNo candidate name supplied.'}));assert.doesNotMatch(unnamed,/<h1>/);
 assert.match(html,/<h2>Summary<\/h2>/);assert.match(html,/<h2>Experience<\/h2>/);assert.match(html,/<h2>Skills<\/h2>/);assert.doesNotMatch(html,/<img/);
});

test('browser recovery validates bounded text and merges no stale evidence or revisions',async()=>{
 const {parseDraftRecovery,recoveryHasChanges}=await import(url(compile('../lib/draft-recovery.ts')));
 const snapshot={draftId:'d',baseRevision:4,capturedAt:'2026-10-08T12:00:00Z',resume:'Unsaved resume',letter:'',jobDescription:draft.jobDescription,feedback:'Review leadership',evidenceTitle:'',evidenceBody:'',evidenceCategory:'Skills'};
 const recovered=parseDraftRecovery(JSON.stringify(snapshot),'d');assert.equal(recovered.resume,'Unsaved resume');assert.equal(recoveryHasChanges(recovered,draft),true);
 assert.equal(parseDraftRecovery(JSON.stringify(snapshot),'other'),null);assert.equal(parseDraftRecovery('broken','d'),null);
 assert.equal(parseDraftRecovery(JSON.stringify({...snapshot,resume:'x'.repeat(20001)}),'d'),null);
 assert.equal(recoveryHasChanges({...snapshot,resume:draft.resume,feedback:''},draft),false);
});

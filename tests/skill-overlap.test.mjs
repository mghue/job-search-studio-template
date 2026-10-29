import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../lib/skill-overlap.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const { compareSkills, comparisonHighlights, highlightSegments, highlightsForText, customSkillTerms, matchingCareerEvidence, skillTerms } = await import(moduleUrl);
const byId = (rows, id) => rows.find(row => row.id === id);

test('questions, historical lists, venue specifications and editorial rules never close skill gaps', () => {
  const records = ['Historical reference', 'Review queue', 'Workshop notes', 'Application strategy', 'Venue portfolio', 'Profile', 'Skills'].map((category, i) => ({id:String(i),category,status:'User confirmed',title:'Lua',body:'Used Lua with AI assistance.'}));
  const term = skillTerms.find(t => t.id === 'lua');
  assert.deepEqual(matchingCareerEvidence(records, term).map(e => e.category), ['Skills']);
  assert.deepEqual(matchingCareerEvidence([{...records.at(-1),pendingRecalculation:true}], term), []);
});

test('AV aliases match whole terms despite case, Unicode hyphens and whitespace', () => {
  const rows = compareSkills('Q-SYS; Google Meet; AV-over-IP; VLANs; DSP configuration; CTS.', 'Q Sys control; Google\nMeet rooms; AV over IP; VLAN; digital signal processing; Certified Technology Specialist.');
  for (const id of ['qsys', 'google-meet', 'av-over-ip', 'vlans', 'dsp', 'cts']) assert.ok(byId(rows, id)?.resumeHits.length, id);
  assert.ok(compareSkills('Q‑SYS', 'qsys')[0].resumeHits.length);
});

test('training/platform overlap does not imply Lua, Logitech, Netgear, Workspace admin or CTS-D', () => {
  const rows = compareSkills('Q-SYS Level 2; CTS; Google Meet; Dante.', 'Q-SYS Level 2, CTS or CTS-D; Lua, Logitech, Netgear and Google Workspace administration. Dante.');
  for (const id of ['lua', 'logitech', 'netgear', 'google-workspace', 'cts-d']) assert.equal(byId(rows, id).resumeHits.length, 0, id);
  assert.ok(byId(rows, 'qsys').resumeHits.length);
  assert.ok(byId(rows, 'cts').resumeHits.length);
});

test('CTS-D does not become CTS, and substring matches do not create skills', () => {
  const rows = compareSkills('CTS-D; a candidate reacted to a queue and evaluated a programmatic improvement.', 'CTS; React; NDI; EQ; APIs; Programming.');
  assert.ok(rows.every(row => row.resumeHits.length === 0));
  assert.equal(byId(compareSkills('Certified Technology Specialist - Design', 'CTS'), 'cts').resumeHits.length, 0);
});

test('explicit negative claims are not shared skills, but an independent positive claim remains usable', () => {
  const rows = compareSkills('No Lua experience; without CTS-D. Logitech is unconfirmed.\nNot proficient in Netgear or SMPTE 2110.\nDante configured at work.', 'Lua; CTS-D; Logitech; Netgear; SMPTE 2110; Dante.');
  for (const id of ['lua', 'cts-d', 'logitech', 'netgear', 'smpte-2110']) assert.equal(byId(rows, id).resumeHits.length, 0, id);
  assert.ok(byId(rows, 'dante').resumeHits.length);
  const positive = compareSkills('No Lua at that site. Later used Lua on another project.', 'Lua');
  assert.equal(byId(positive, 'lua').resumeHits.length, 1);
});

test('longest phrases win without nesting marks; original text is preserved exactly', () => {
  const resume = 'Zoom Rooms with DSP.\nKeep punctuation, résumé accents and spacing.';
  const posting = 'Use Zoom Rooms, DSP and Lua. <script>alert(1)</script>';
  const rows = compareSkills(resume, posting);
  for (const [name, text] of [['resume', resume], ['posting', posting]]) {
    const ranges = comparisonHighlights(rows, name);
    assert.equal(highlightSegments(text, ranges).map(segment => segment.text).join(''), text);
    assert.ok(ranges.every((range, i) => !i || range.start >= ranges[i-1].end));
  }
  const ranges = comparisonHighlights(rows, 'posting');
  assert.equal(ranges[0].label, 'Zoom Rooms');
  assert.equal(ranges.find(range => range.skillId === 'lua').kind, 'posting-only');
  assert.ok(comparisonHighlights(rows, 'resume').every(range => range.kind === 'shared'));
  const platform = compareSkills('Zoom.', 'Zoom Rooms required.');
  assert.equal(byId(platform, 'zoom'), undefined);
  assert.equal(byId(platform, 'zoom-rooms').resumeHits.length, 0);
});

test('resume preview highlights rebase for bullets and do not highlight resume-only terms', () => {
  const rows = compareSkills('• Used Dante and AutoCAD.\n• No Lua experience.', 'Dante; Lua.');
  const text = 'Used Dante and AutoCAD.';
  const ranges = highlightsForText(text, rows);
  assert.deepEqual(ranges.map(range => range.label), ['Dante']);
  assert.equal(highlightSegments(text, ranges).map(segment => segment.text).join(''), text);
  assert.equal(highlightsForText('No Lua experience.', rows).length, 0);
});

test('custom phrases are literal, bounded and case-insensitive; empty/missing documents are safe', () => {
  const rows = compareSkills('C++ and AAC-ELD.', 'C++ and AAC-ELD required.', ['C++', 'AAC-ELD', 'AAC-ELD']);
  assert.equal(rows.filter(row => row.id.startsWith('custom:')).length, 2);
  assert.ok(rows.every(row => row.resumeHits.length));
  assert.equal(customSkillTerms(['', 123, 'x', 'x'.repeat(61), 'line\nbreak', ' AAC-ELD ', 'aac-eld', 'q sys']).length, 1);
  assert.deepEqual(compareSkills('Dante', ''), []);
  assert.deepEqual(comparisonHighlights(compareSkills('', 'Dante'), 'resume'), []);
  assert.deepEqual(highlightSegments('', []), [{text:''}]);
});

test('React previews keep highlighting out of copied text and safely escape source markup', async () => {
  const runtime = JSON.stringify(import.meta.resolve('react/jsx-runtime'));
  const compile = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText.replaceAll('"react/jsx-runtime"', runtime)).toString('base64');
  const highlightsUrl = compile(readFileSync(new URL('../components/skill-highlights.tsx', import.meta.url), 'utf8').replace('"../lib/skill-overlap"', JSON.stringify(moduleUrl)));
  const { SkillHighlights } = await import(highlightsUrl);
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const text = 'Dante <img src=x onerror=alert(1)> Lua.';
  const comparison = compareSkills('Dante.', text);
  const on = renderToStaticMarkup(createElement(SkillHighlights, {text, ranges:comparisonHighlights(comparison, 'posting')}));
  const off = renderToStaticMarkup(createElement(SkillHighlights, {text, ranges:[]}));
  assert.match(on, /skill-shared/);
  assert.match(on, /skill-posting-only/);
  assert.match(on, /&lt;img/);
  assert.doesNotMatch(on, /<img/);
  assert.doesNotMatch(off, /<mark/);
  assert.equal(text, 'Dante <img src=x onerror=alert(1)> Lua.');
});

test('an event program is not automatically treated as programming experience',()=>{
 const rows=compareSkills('Managed the event program and presentation agenda.','Programming and Lua required.');
 assert.equal(rows.find(r=>r.id==='programming').resumeHits.length,0);
});

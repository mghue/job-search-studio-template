import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../lib/career-review.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { addTailoringEvidence } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
const now = '2026-10-08T01:00:00.000Z';
const draft = id => ({ id, name: 'Company AV Engineer', company: 'Example Company', role: 'Senior AV Engineer', leadId: 'lead-' + id, url: 'https://example.com/jobs/1', status: 'Ready to apply', resume: 'Existing carefully tailored resume.', letter: 'Existing letter.', notes: 'Keep these review notes.', resumeBasisHash: 'a'.repeat(64), resumeUpdatedAt: now });
const workspace = () => ({ profile: { name: 'Example Candidate', headline: 'Senior AV Manager', location: 'Example City', email: '', phone: '', linkedin: '', summary: '' }, sources: [{ id: 'old-source', name: 'Original resume', text: 'Original facts.', disposition: 'Original document', note: '' }], entries: [{ id: 'old-entry', category: 'Experience', title: 'Earlier work', body: 'Original evidence.', evidence: 'Resume-supported', status: 'Resume supported', tags: [], sourceIds: ['old-source'] }], drafts: [draft('selected'), draft('untouched')] });
const input = { title: 'Secure remote rebooting', body: 'I deployed secure remote rebooting for AV devices across multiple Example Employer offices.', category: 'Skills' };

test('owner-confirmed wiki evidence, dated provenance and linked pending revision form one coherent addition', () => {
  const original = workspace();
  const result = addTailoringEvidence(original, 'selected', input, now);
  const entry = result.entries.at(-1), source = result.sources.at(-1), request = result.drafts[0].editRequests.at(-1);
  assert.equal(entry.title, input.title);
  assert.equal(entry.body, input.body);
  assert.equal(entry.category, 'Skills');
  assert.equal(entry.status, 'User confirmed');
  assert.deepEqual(entry.tags, ['Tailoring addition', 'Example Company']);
  assert.deepEqual(entry.sourceIds, [source.id]);
  assert.match(entry.id, /^tailoring-evidence-/);
  assert.match(source.id, /^tailoring-source-/);
  assert.equal(source.name, 'Career details added during job tailoring');
  assert.equal(source.disposition, 'User-supplied source');
  for (const text of [entry.evidence, source.text]) {
    assert.ok(text.includes(now));
    assert.ok(text.includes('Example Company'));
    assert.ok(text.includes('Senior AV Engineer'));
  }
  assert.ok(source.text.includes(input.body));
  assert.match(source.note, /confirmed by the workspace owner/);
  assert.equal(request.status, 'Open');
  assert.equal(request.createdAt, now);
  assert.deepEqual(request.evidenceIds, [entry.id]);
  assert.ok(request.text.includes(entry.id));
  assert.ok(request.text.includes(input.title));
  assert.ok(request.text.includes(input.body));
  assert.match(request.text, /where it matches the full posting/);
  assert.ok(request.text.length <= 4000);
  assert.equal(result.drafts[0].status, 'In review');
});

test('does not mutate original workspace, rewrite documents, alter other drafts or remove prior requests', () => {
  const original = workspace();
  original.drafts[0].editRequests = [{ id: 'previous', text: 'Earlier feedback.', status: 'Open', createdAt: now }];
  const before = structuredClone(original);
  const result = addTailoringEvidence(original, 'selected', input, now);
  assert.deepEqual(original, before);
  assert.equal(result.profile, original.profile);
  assert.equal(result.entries[0], original.entries[0]);
  assert.equal(result.sources[0], original.sources[0]);
  assert.equal(result.drafts[1], original.drafts[1]);
  assert.equal(result.drafts[0].resume, original.drafts[0].resume);
  assert.equal(result.drafts[0].letter, original.drafts[0].letter);
  assert.equal(result.drafts[0].notes, original.drafts[0].notes);
  assert.equal(result.drafts[0].resumeBasisHash, original.drafts[0].resumeBasisHash);
  assert.equal(result.drafts[0].resumeUpdatedAt, original.drafts[0].resumeUpdatedAt);
  assert.deepEqual(result.drafts[0].editRequests[0], original.drafts[0].editRequests[0]);
});

test('reuses only the most recent tailoring source and preserves its earlier text immutably', () => {
  const original = workspace();
  original.sources.push({ id: 'tailoring-source-older', name: 'Earlier', text: 'Older detail.', disposition: 'User-supplied source', note: 'Owner confirmed.' });
  original.sources.push({ id: 'tailoring-source-latest', name: 'Latest', text: 'Most recent detail.', disposition: 'User-supplied source', note: 'Owner confirmed.' });
  const result = addTailoringEvidence(original, 'selected', input, now);
  assert.equal(result.sources.length, original.sources.length);
  assert.equal(result.sources[1], original.sources[1]);
  assert.notEqual(result.sources[2], original.sources[2]);
  assert.ok(result.sources[2].text.startsWith('Most recent detail.\n\n'));
  assert.ok(result.sources[2].text.includes(input.body));
  assert.equal(original.sources[2].text, 'Most recent detail.');
  assert.deepEqual(result.entries.at(-1).sourceIds, ['tailoring-source-latest']);
});

test('creates a new source when latest source would overflow rather than appending to an older source', () => {
  const original = workspace();
  original.sources.push({ id: 'tailoring-source-older', name: 'Older', text: 'Has room.', disposition: 'User-supplied source', note: '' });
  original.sources.push({ id: 'tailoring-source-latest', name: 'Latest', text: 'x'.repeat(35000), disposition: 'User-supplied source', note: '' });
  const result = addTailoringEvidence(original, 'selected', input, now);
  assert.equal(result.sources.length, original.sources.length + 1);
  assert.equal(result.sources[1], original.sources[1]);
  assert.equal(result.sources[2], original.sources[2]);
  assert.ok(result.sources.at(-1).text.length <= 35000);
  assert.deepEqual(result.entries.at(-1).sourceIds, [result.sources.at(-1).id]);
});

test('source capacity still permits reuse but blocks a new source, entry and request limits reject atomically', () => {
  const fullSources = workspace();
  fullSources.sources = Array.from({ length: 79 }, (_, i) => ({ id: 'source-' + i, name: 'Source', text: '', disposition: '', note: '' }));
  fullSources.sources.push({ id: 'tailoring-source-latest', name: 'Tailoring', text: 'Recent fact.', disposition: 'User-supplied source', note: '' });
  const reused = addTailoringEvidence(fullSources, 'selected', input, now);
  assert.equal(reused.sources.length, 80);
  fullSources.sources[79].text = 'x'.repeat(35000);
  assert.throws(() => addTailoringEvidence(fullSources, 'selected', input, now), /80-source limit/);
  const fullEntries = workspace();
  fullEntries.entries = Array.from({ length: 300 }, (_, i) => ({ ...fullEntries.entries[0], id: 'entry-' + i }));
  assert.throws(() => addTailoringEvidence(fullEntries, 'selected', input, now), /300-entry limit/);
  const fullRequests = workspace();
  fullRequests.drafts[0].editRequests = Array.from({ length: 30 }, (_, i) => ({ id: 'request-' + i, text: 'Feedback', status: 'Open', createdAt: now }));
  const before = structuredClone(fullRequests);
  assert.throws(() => addTailoringEvidence(fullRequests, 'selected', input, now), /30-request limit/);
  assert.deepEqual(fullRequests, before);
});

test('validates input boundaries, existing draft and date without deriving claims from the job description', () => {
  for (const change of [{ title: ' ' }, { title: 'x'.repeat(181) }, { body: '' }, { body: 'x'.repeat(3001) }, { category: 'Achievements' }]) assert.throws(() => addTailoringEvidence(workspace(), 'selected', { ...input, ...change }, now));
  assert.throws(() => addTailoringEvidence(workspace(), 'missing', input, now), /existing application/);
  assert.throws(() => addTailoringEvidence(workspace(), 'selected', input, 'invalid date'), /date is invalid/);
  const boundary = addTailoringEvidence(workspace(), 'selected', { title: 'x'.repeat(180), body: 'y'.repeat(3000), category: 'Project portfolio' }, now);
  assert.equal(boundary.entries.at(-1).title.length, 180);
  assert.equal(boundary.entries.at(-1).body.length, 3000);
  assert.ok(boundary.drafts[0].editRequests.at(-1).text.length <= 4000);
  assert.equal(boundary.drafts[0].resume, 'Existing carefully tailored resume.');
});

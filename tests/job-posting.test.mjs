import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../lib/job-posting.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const dataModule = 'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64');
const { extractJobPosting, importJobPosting, supportedPostingUrl, postingHtmlToText, readPublicEmployerPage } = await import(dataModule);
const routeSource = readFileSync(new URL('../app/api/job-posting/route.ts', import.meta.url), 'utf8').replace('"../../../lib/job-posting"', JSON.stringify(dataModule));
const routeCode = ts.transpileModule(routeSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { POST } = await import('data:text/javascript;base64,' + Buffer.from(routeCode).toString('base64'));
const when = '2026-10-08T01:00:00Z';
const ld = value => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;

test('captures single-dollar and trailing-USD salary ranges without consuming following words',async()=>{
 for(const [salary,range] of [['Our cash compensation is $185,000-208,000 for San Francisco.','$185,000-208,000'],['The base salary range is 144,000 USD - 230,000 USD.','144,000 USD - 230,000 USD'],['Annual salary is $100,000 - $150,000 and may vary.','$100,000 - $150,000']]){
  const result=await extractJobPosting(ld({'@type':'JobPosting',title:'AV Engineer',description:'This role operates AV systems. Qualifications: 8 years of AV experience. '+salary}),'https://jobs.ashbyhq.com/company/job',when);
  assert.equal(result.posting.payRange,range);
 }
});

test('Apple imports every qualification, responsibility and ordered localized footer', async () => {
  const jobsData = {
    postingTitle: 'Senior AV Manager', selectedLocale: 'en_US', postingDateMeta: '2026-10-01',
    locations: [{ city: 'Cupertino', stateProvince: 'California', countryName: 'United States' }],
    localizations: { en_US: { posting: { postingTitle: 'Senior AV Manager', jobSummary: 'Lead our AV team.', description: 'This role owns technical production.', responsibilities: 'Lead systems and staff.', minimumQualifications: '10 years of AV experience.', preferredQualifications: 'Final preferred requirement: HDR workflows.' } } },
    postingFooters: [{ localizations: { en_US: [
      { displayOrder: 2, name: 'Application Deadline', content: '<p>Final footer: applications on an ongoing basis.</p>' },
      { displayOrder: 1, name: 'Pay & Benefits', content: '<p>The base pay range for this role is between $233,900 and $351,800.</p>' },
    ] } }],
  };
  const state = { loaderData: { jobDetails: { jobsData } } };
  const html = `<nav>Navigation noise</nav><script>window.__staticRouterHydrationData = JSON.parse(${JSON.stringify(JSON.stringify(state))});</script>`;
  const result = await extractJobPosting(html, 'https://jobs.apple.com/en-us/details/2001/av', when);
  assert.match(result.text, /Final preferred requirement: HDR workflows/);
  assert.match(result.text, /Final footer: applications on an ongoing basis/);
  assert.ok(result.text.indexOf('Pay & Benefits') < result.text.indexOf('Application Deadline'));
  assert.doesNotMatch(result.text, /Navigation noise|loaderData/);
  assert.equal(result.posting.payRange, 'between $233,900 and $351,800');
  assert.equal(result.posting.payBasis, ''); // Apple did not state a pay period here.
  assert.equal(result.posting.datePosted, '2026-10-01');
  assert.equal(result.posting.hash.length, 64);
  assert.equal(result.posting.status, 'full');
  const incomplete = structuredClone(state);
  delete incomplete.loaderData.jobDetails.jobsData.localizations.en_US.posting.minimumQualifications;
  await assert.rejects(extractJobPosting(`<script>window.__staticRouterHydrationData=JSON.parse(${JSON.stringify(JSON.stringify(incomplete))})</script>`, 'https://jobs.apple.com/en-us/details/2001/av', when), /part of the posting/);
});

test('Greenhouse combines introduction, nested full content, salary, conclusion and application instructions', async () => {
  const jobPost = { title: 'AV Engineer', introduction: '<h2>About us</h2><p>Introduction.</p>', content: '<div><div>About the role</div><p>This role leads AV.</p><h2>Responsibilities</h2><ul><li>Design rooms.</li></ul><h2>Qualifications</h2><ul><li>8 years experience.</li><li>Final nested requirement: secure remote devices.</li></ul></div>', conclusion: '<h2>Logistics</h2><p>Final footer: up to 8 weeks travel.</p>', job_post_location: 'San Francisco, CA', published_at: '2026-08-12', pay_ranges: [{ title: 'Annual Salary:', description: '<p>Annual compensation.</p>', min: '$285,000', max: '$325,000' }], questions: [{ label: 'Why this company?', description: '<p>Answer in your own words.</p>', required: true, fields: [{ type: 'textarea' }] }] };
  const state = { state: { loaderData: { 'routes/$url_token_.jobs_.$job_post_id': { jobPost } } } };
  const html = `<div class="job__description"><div>Only a nested summary</div></div><script>window.__remixContext=${JSON.stringify(state)};</script>`;
  const result = await extractJobPosting(html, 'https://job-boards.greenhouse.io/anthropic/jobs/123', when);
  assert.match(result.text, /Introduction/);
  assert.match(result.text, /Final nested requirement: secure remote devices/);
  assert.match(result.text, /Final footer: up to 8 weeks travel/);
  assert.match(result.text, /\$285,000 - \$325,000/);
  assert.match(result.text, /Why this company\? \(required\)/);
  assert.match(result.posting.applicationDetails, /Answer in your own words/);
  assert.equal(result.posting.payBasis, 'Annual');
  assert.doesNotMatch(result.text, /Only a nested summary|__remixContext/);
});

test('JobPosting graph preserves final requirement/pay/footer and ignores unrelated website/scripts', async () => {
  const job = { '@type': 'JobPosting', title: 'AV Events Engineer', description: 'About this role\n\nResponsibilities\nRun live events.\n\nQualifications\n8 years experience.\nFinal requirement: travel.\n\nThe range for this role is $187,000.00 - $300,000.00.\n\nFinal footer: equal opportunities.', datePosted: '2026-06-19', validThrough: '2026-12-16', jobLocation: { address: { addressLocality: 'Los Angeles', addressRegion: 'CA' } } };
  const html = `<nav>Page navigation</nav><script>var ignored='noise'</script>${ld({ '@graph': [{ '@type': 'WebSite', name: 'Ignore' }, job] })}`;
  const result = await extractJobPosting(html, 'https://explore.jobs.netflix.net/careers/job/123', when);
  assert.match(result.text, /Final requirement: travel/);
  assert.match(result.text, /Final footer: equal opportunities/);
  assert.equal(result.posting.location, 'Los Angeles, CA');
  assert.equal(result.posting.payRange, '$187,000.00 - $300,000.00');
  assert.equal(result.posting.payBasis, '');
  assert.doesNotMatch(result.text, /Page navigation|ignored|WebSite/);
  await assert.rejects(extractJobPosting(ld({ ...job, validThrough: '2020-01-01' }), 'https://explore.jobs.netflix.net/careers/job/123', when), /period has ended/);
});

test('Ashby adds public compensation philosophy and benefits to full structured description', async () => {
  const job = { '@type': 'JobPosting', title: 'Technical Producer', description: '<h2>Responsibilities</h2><p>This role supports events.</p><h2>Qualifications</h2><p>10 years experience.</p>', baseSalary: { value: { minValue: 240000, maxValue: 266000, unitText: 'YEAR' } } };
  const appData = { posting: { title: job.title, descriptionHtml: job.description, isListed: true, compensationTierSummary: '$240K – $266K • Offers Equity', scrapeableCompensationSalarySummary: '$240K - $266K', compensationPhilosophyHtml: '<p>Final compensation footer: medical, dental, vision.</p>' } };
  const result = await extractJobPosting(ld(job) + `<script>window.__appData = ${JSON.stringify(appData)};</script>`, 'https://jobs.ashbyhq.com/openai/id', when);
  assert.match(result.text, /Final compensation footer: medical, dental, vision/);
  assert.equal(result.posting.payRange, '$240K - $266K');
  assert.equal(result.posting.payBasis, 'Annual');
});

test('SuccessFactors takes all nested spans through the final qualification and compensation footer', async () => {
  const html = '<h1><span itemprop="title">Event Production Lead</span></h1><meta itemprop="datePosted" content="Thu Sep 24 07:00:00 UTC 2026"><meta itemprop="addressLocality" content="Costa Mesa"><span itemprop="description"><span class="jobdescription"><p>This role owns event production.</p></span><span><h2>Qualifications</h2><p>10 years experience.</p><span>Final nested requirement: Q-SYS.</span></span><p>The range for this position is $114,600.00 to $206,300.00.</p><p>Final benefits footer.</p></span><footer>Unrelated navigation</footer>';
  const result = await extractJobPosting(html, 'https://careers.acuityinc.com/job/test/123/', when);
  assert.match(result.text, /Final nested requirement: Q-SYS/);
  assert.match(result.text, /Final benefits footer/);
  assert.doesNotMatch(result.text, /Unrelated navigation/);
  assert.equal(result.posting.payRange, '$114,600.00 to $206,300.00');
  assert.equal(result.posting.payBasis, '');
});

test('HTML text keeps bullets and meaningful links while excluding scripts and styles', () => {
  const value = postingHtmlToText('<p>We &amp; you.</p><ul><li>CTS&nbsp;required.</li><li><a href="https://example.com/policy">Application policy</a></li></ul><script>alert("noise")</script><style>.hidden{}</style>');
  assert.match(value, /• CTS required\./);
  assert.match(value, /Application policy \(https:\/\/example.com\/policy\)/);
  assert.doesNotMatch(value, /alert|hidden/);
});

test('rejects private, credential-bearing and unsupported URLs without making requests', async () => {
  for (const url of ['http://jobs.apple.com/a', 'https://127.0.0.1/a', 'https://localhost/a', 'https://jobs.apple.com.evil.test/a', 'https://user:secret@jobs.apple.com/a', 'https://jobs.apple.com:444/a', 'https://unknown.example/a']) assert.throws(() => supportedPostingUrl(url));
  const result = await POST(new Request('https://studio.test/api/job-posting', { method: 'POST', body: JSON.stringify({ url: 'https://127.0.0.1/private' }) }));
  assert.equal(result.status, 400);
  await assert.rejects(extractJobPosting('<h1>Just a moment</h1><script>challenge()</script>', 'https://jobs.apple.com/a', when), /complete readable posting/);
});

test('public retrieval follows only allowlisted redirects and never returns a truncated description', async () => {
  const original = globalThis.fetch;
  try {
    const calls = [];
    globalThis.fetch = async (url, options) => { calls.push({ url, options }); return new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/private' } }); };
    await assert.rejects(importJobPosting('https://jobs.apple.com/a'), /Private, sign-in, and unsupported/);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.method, 'GET');
    assert.equal(calls[0].options.redirect, 'manual');
    assert.equal(calls[0].options.headers.Authorization, undefined);
    const huge = { '@type': 'JobPosting', title: 'AV Engineer', description: 'Responsibilities\n\nThis role designs AV.\n\nQualifications\n\n10 years experience.\n' + 'Long content. '.repeat(6000) };
    await assert.rejects(extractJobPosting(ld(huge), 'https://jobs.ashbyhq.com/company/id', when), /not truncated/);
  } finally { globalThis.fetch = original; }
});

test('Greenhouse public API fallback preserves the entire nested content and never uses update date as posted date', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async url => url.includes('boards-api.greenhouse.io')
      ? Response.json({ id: 123, title: 'AV Engineer', location: { name: 'San Francisco' }, updated_at: '2026-09-10', content: '&lt;div&gt;&lt;div&gt;This role designs AV.&lt;/div&gt;&lt;h2&gt;Qualifications&lt;/h2&gt;&lt;p&gt;10 years experience.&lt;/p&gt;&lt;div&gt;Final nested requirement.&lt;/div&gt;&lt;/div&gt;' })
      : new Response('<html>Shell only</html>', { headers: { 'Content-Type': 'text/html' } });
    const result = await importJobPosting('https://job-boards.greenhouse.io/company/jobs/123');
    assert.match(result.text, /Final nested requirement/);
    assert.equal(result.posting.datePosted, '');
    assert.match(result.posting.method, /public boards API/);
  } finally { globalThis.fetch = original; }
});

test('PageUp preserves nested responsibilities, final qualification and footer and rejects an expired closing date',async()=>{
 const html='<div id="job-content"><h2>Manager, Mountain Audio-Visual</h2><span class="location">Malibu Campus</span><div id="job-details"><p>This role leads live events.</p><div><h3>Qualifications</h3><p>Five years experience.</p><p>Final requirement: network troubleshooting.</p></div><p>Expected Pay Range: $76,000 - $80,000 per year</p><p>Final screening footer.</p></div><p><b>Advertised:</b> <time datetime="2026-07-24T16:20:00Z">24 Jul 2026</time><b>Applications close:</b> <time datetime="2026-12-31">31 Dec 2026</time></p></div><footer>Noise</footer>';
 const url='https://careers.pageuppeople.com/676/cw/en/job/505169/manager-mountain-audiovisual';
 const r=await extractJobPosting(html,url,when);
 assert.match(r.text,/Final requirement: network troubleshooting/);assert.match(r.text,/Final screening footer/);assert.doesNotMatch(r.text,/Noise/);assert.equal(r.posting.location,'Malibu Campus');assert.equal(r.posting.datePosted,'2026-07-24T16:20:00Z');
 await assert.rejects(extractJobPosting(html.replace('2026-12-31','2020-12-31'),url,when),/period has ended/);
 for(const u of ['https://jobs.jobvite.com/pinnaclelive/job/id','https://careers.kinly.com/o/av-field-engineer'])assert.equal(supportedPostingUrl(u).href,u);
 assert.throws(()=>supportedPostingUrl('https://careers.kinly.com.evil.test/o/job'));
});


test('employer-board discovery preserves relative job links and never substitutes a board for a full posting',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>new Response('<h2>Current jobs</h2><a href="/pinnaclelive/job/current?x=1&amp;y=2">Event Services Supervisor</a><a href="https://jobs.jobvite.com/pinnaclelive/job/other">Venue Manager</a><script>secret_noise</script>',{headers:{'Content-Type':'text/html'}});
 try{const r=await readPublicEmployerPage('https://jobs.jobvite.com/pinnaclelive');assert.match(r.text,/https:\/\/jobs.jobvite.com\/pinnaclelive\/job\/current\?x=1&y=2/);assert.match(r.text,/job\/other/);assert.doesNotMatch(r.text,/secret_noise/);assert.equal(r.posting,undefined);await assert.rejects(readPublicEmployerPage('https://localhost/jobs'));}finally{globalThis.fetch=original;}
});

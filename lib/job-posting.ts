/** Read-only import of public employer postings. No credentials or applications. */
export type FullJobPosting = {
  title: string;
  sourceUrl: string;
  location: string;
  datePosted: string;
  payRange: string;
  payBasis: string;
  retrievedAt: string;
  method: string;
  wordCount: number;
  hash: string;
  status: "full";
  applicationDetails?: string;
};
export type ImportedJobPosting = { text: string; posting: FullJobPosting };

const MAX_RESPONSE_BYTES = 3_000_000;
const MAX_DESCRIPTION = 60_000;
const MAX_FETCH_MS = 15_000;
const publicHosts = new Set([
  "jobs.jobvite.com", "careers.kinly.com", "careers.pageuppeople.com", "jobs.lever.co", "www.gapinc.com", "gapinc.com", "jobs.apple.com", "job-boards.greenhouse.io", "boards.greenhouse.io", "boards-api.greenhouse.io",
  "jobs.ashbyhq.com", "explore.jobs.netflix.net", "careers.acuityinc.com", "careers.qsc.com",
  "careers.salesforce.com", "openai.com", "www.openai.com", "www.anthropic.com", "anthropic.com",
]);

export class PostingImportError extends Error {
  constructor(message: string, public statusCode = 422) { super(message); this.name = "PostingImportError"; }
}

export function supportedPostingUrl(input: string): URL {
  let url: URL;
  try { url = new URL(input); } catch { throw new PostingImportError("Enter the employer's complete HTTPS job-posting URL.", 400); }
  const workday = /^[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com$/.test(url.hostname);
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || (!publicHosts.has(url.hostname) && !workday)) {
    throw new PostingImportError("This importer supports public Apple, Greenhouse, Ashby, Netflix, Lever, Jobvite, Kinly, PageUp, Gap Inc., Acuity/QSC, Salesforce, and Workday career pages. Private, sign-in, and unsupported URLs cannot be imported.", 400);
  }
  url.hash = "";
  return url;
}

type Obj = Record<string, unknown>;
const record = (value: unknown): Obj | undefined => value && typeof value === "object" && !Array.isArray(value) ? value as Obj : undefined;
const str = (value: unknown) => typeof value === "string" ? value : "";
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

const entities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bull: "•", middot: "·", hellip: "…", copy: "©", reg: "®", trade: "™",
};
function decodeEntities(value: string) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]+);/gi, (whole, entity: string) => {
    if (entity[0] !== "#") return entities[entity.toLowerCase()] ?? whole;
    const number = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    return number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff) ? String.fromCodePoint(number) : whole;
  });
}
const clean = (value: string) => value.replace(/\r\n?/g, "\n").replace(/[\t\f\v \u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Preserve every paragraph/list item and public link, without executing source HTML. */
export function postingHtmlToText(input: string): string {
  let html = input;
  // The public Greenhouse API sometimes entity-encodes the HTML content as a whole.
  if (!/<(?:p|div|h[1-6]|ul|li|br|span)\b/i.test(html) && /&lt;(?:p|div|h[1-6]|ul|li|br|span)\b/i.test(html)) html = decodeEntities(html);
  html = html.replace(/<!--[^]*?-->/g, "").replace(/<(script|style|noscript|svg)\b[^>]*>[^]*?<\/\1\s*>/gi, "");
  html = html.replace(/<a\b([^>]*)>([^]*?)<\/a\s*>/gi, (_whole, attrs: string, label: string) => {
    const match = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const href = decodeEntities(match?.[1] ?? match?.[2] ?? "");
    const text = label.replace(/<[^>]*>/g, "");
    return /^https?:\/\//i.test(href) && !decodeEntities(text).includes(href) ? `${label} (${href})` : label;
  });
  html = html.replace(/<br\b[^>]*>/gi, "\n").replace(/<li\b[^>]*>/gi, "\n• ").replace(/<\/?(?:p|div|section|article|h[1-6]|ul|ol|table|tr|blockquote)\b[^>]*>/gi, "\n\n").replace(/<\/li\s*>/gi, "\n").replace(/<[^>]*>/g, "");
  return clean(decodeEntities(html));
}

function scripts(html: string): { attrs: string; text: string }[] {
  return [...html.matchAll(/<script\b([^>]*)>([^]*?)<\/script\s*>/gi)].map(match => ({ attrs: match[1], text: match[2] }));
}
function parseJson(value: string): unknown { try { return JSON.parse(value); } catch { return undefined; } }

/** Read a JSON object assignment without evaluating JavaScript or stopping at a nested brace. */
function assignedObject(script: string, variable: string): Obj | undefined {
  const escaped = variable.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*=\\s*`).exec(script);
  if (!match) return undefined;
  let start = match.index + match[0].length;
  while (/\s/.test(script[start] ?? "") && start < script.length) start++;
  if (script.slice(start, start + 10) === "JSON.parse") {
    const literal = /^JSON\.parse\(\s*("(?:[^"\\]|\\.)*")\s*\)/.exec(script.slice(start));
    const inner = literal && parseJson(literal[1]);
    return typeof inner === "string" ? record(parseJson(inner)) : undefined;
  }
  if (script[start] !== "{") return undefined;
  let depth = 0, inString = false, escapedString = false;
  for (let i = start; i < script.length; i++) {
    const character = script[i];
    if (inString) {
      if (escapedString) escapedString = false;
      else if (character === "\\") escapedString = true;
      else if (character === '"') inString = false;
    } else if (character === '"') inString = true;
    else if (character === "{") depth++;
    else if (character === "}" && --depth === 0) return record(parseJson(script.slice(start, i + 1)));
  }
  return undefined;
}

function attr(tag: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const result = new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return decodeEntities(result?.[1] ?? result?.[2] ?? result?.[3] ?? "");
}
/** Find the matching outer element, including all nested elements of the same tag. */
function elementWithAttribute(html: string, name: string, value: string): string {
  const tags = /<\/?([a-z][\w:-]*)\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = tags.exec(html))) {
    if (match[0].startsWith("</") || attr(match[0], name) !== value) continue;
    const tagName = match[1].toLowerCase(), start = tags.lastIndex;
    if (/\/\s*>$/.test(match[0]) || ["meta", "input", "img", "link", "br"].includes(tagName)) return attr(match[0], "content");
    let depth = 1, next: RegExpExecArray | null;
    while ((next = tags.exec(html))) {
      if (next[1].toLowerCase() !== tagName) continue;
      if (next[0].startsWith("</")) depth--;
      else if (!/\/\s*>$/.test(next[0])) depth++;
      if (!depth) return html.slice(start, next.index);
    }
    throw new PostingImportError("The employer's description was incomplete in the response. Try the direct employer posting URL.");
  }
  return "";
}
function section(title: string, content: unknown): string {
  const body = postingHtmlToText(str(content));
  return body ? `${title}\n\n${body}` : "";
}
function join(parts: string[]) { return parts.filter(Boolean).join("\n\n"); }
function locations(value: unknown): string {
  return array(Array.isArray(value) ? value : [value]).map(item => {
    const obj = record(item); if (!obj) return "";
    const address = record(obj.address) ?? obj;
    const country = record(address.addressCountry);
    const city = str(address.addressLocality) || str(address.city) || str(address.name);
    const region = str(address.addressRegion) || str(address.stateProvince);
    const nation = str(address.addressCountry) || str(country?.name) || str(address.countryName);
    // Some sources already include the country in their region value (e.g. "CA,US").
    return [city, region, region.split(/,\s*/).includes(nation) ? "" : nation].filter(Boolean).join(", ");
  }).filter(Boolean).join("; ");
}
function payFromText(text: string): { payRange: string; payBasis: string } {
  // Keep the exact printed range, including punctuation, rather than normalizing dollars.
  const money = String.raw`\d(?:[\d,]*\d)?(?:\.\d+)?(?:\s*[kKmM](?![a-zA-Z]))?`;
  const ranges = [...text.matchAll(new RegExp(String.raw`(?:between\s+)?(?:US\s*)?\$\s*${money}\s*(?:[-–—]|to|and)\s*(?:US\s*)?\$?\s*${money}|${money}\s+USD\s*(?:[-–—]|to|and)\s*${money}\s+USD`, 'g'))];
  const valid = ranges.filter(match => {
    const around = text.slice(Math.max(0, (match.index ?? 0) - 300), (match.index ?? 0) + match[0].length + 100);
    return /salary|compensation|pay\s|range\s+for\s+(?:this|the)\s+(?:role|position)/i.test(around);
  });
  const payRange = [...new Set(valid.map(match => match[0]))].join("; ");
  const basis = valid.map(match => text.slice(Math.max(0, (match.index ?? 0) - 650), (match.index ?? 0) + match[0].length + 70)).join("\n");
  const payBasis = /annually|annual (?:base )?(?:salary|compensation)|per year|\/year/i.test(basis) ? "Annual" : /per hour|hourly|\/hour/i.test(basis) ? "Hourly" : /per month|monthly|\/month/i.test(basis) ? "Monthly" : "";
  return { payRange, payBasis };
}
function jsonLdPostings(input: unknown): Obj[] {
  if (Array.isArray(input)) return input.flatMap(jsonLdPostings);
  const obj = record(input); if (!obj) return [];
  const types = Array.isArray(obj["@type"]) ? obj["@type"] : [obj["@type"]];
  return types.includes("JobPosting") ? [obj] : jsonLdPostings(obj["@graph"]);
}
function applicationQuestions(value: unknown): string {
  return array(value).map(item => {
    const question = record(item); if (!question) return "";
    const fields = array(question.fields).map(field => {
      const obj = record(field); if (!obj) return "";
      const files = array(obj.allowed_filetypes).map(str).filter(Boolean);
      return [str(obj.type), files.length ? `Accepted files: ${files.join(", ")}` : ""].filter(Boolean).join("; ");
    }).filter(Boolean).join("; ");
    return join([`${str(question.label)}${question.required === true ? " (required)" : ""}`, postingHtmlToText(str(question.description)), fields]);
  }).filter(Boolean).join("\n\n");
}
type Candidate = { title: string; description: string; location?: string; datePosted?: string; payRange?: string; payBasis?: string; method: string; applicationDetails?: string; employmentType?: string; validThrough?: string };

function appleCandidate(state: Obj): Candidate | undefined {
  const details = record(record(state.loaderData)?.jobDetails), data = record(details?.jobsData);
  if (!data) return undefined;
  const locale = str(data.selectedLocale) || "en_US";
  const localized = record(record(record(data.localizations)?.[locale])?.posting) ?? data;
  const get = (key: string) => str(localized[key]) || str(data[key]);
  // These named source fields prove we captured qualifications, not just Apple's summary.
  if (!get("description") || !get("minimumQualifications") || !get("preferredQualifications")) throw new PostingImportError("Apple returned only part of the posting. Description and both qualification sections are required before this can be marked full.");
  const footers = array(data.postingFooters).flatMap(item => array(record(record(item)?.localizations)?.[locale])).map(record).filter((item): item is Obj => !!item).sort((a, b) => Number(a.displayOrder ?? 0) - Number(b.displayOrder ?? 0));
  const description = join([
    section("Summary", get("jobSummary")), section("Description", get("description")), section("Responsibilities", get("responsibilities")),
    section("Minimum Qualifications", get("minimumQualifications")), section("Preferred Qualifications", get("preferredQualifications")),
    ...footers.map(footer => section(str(footer.label) || str(footer.name), footer.content)),
  ]);
  return { title: get("postingTitle"), description, location: locations(data.locations), datePosted: str(data.postingDateMeta) || str(data.longPostingDate) || str(data.postingDate), method: "Apple complete localized job data", ...payFromText(description) };
}
function greenhouseCandidate(state: Obj): Candidate | undefined {
  const loader = record(record(state.state)?.loaderData);
  const route = loader && Object.values(loader).map(record).find(item => record(item?.jobPost));
  const post = record(route?.jobPost);
  if (!post) return undefined;
  if (post.redirect_to) throw new PostingImportError("This Greenhouse posting redirects to another page and is not currently available.");
  if (!str(post.content) || !("introduction" in post) || !("conclusion" in post)) throw new PostingImportError("Greenhouse did not return all posting sections. A partial description cannot be imported as full.");
  const payRanges = array(post.pay_ranges).map(record).filter((item): item is Obj => !!item);
  const salary = payRanges.map(pay => join([str(pay.title), postingHtmlToText(str(pay.description)), `${str(pay.min)} - ${str(pay.max)}`])).filter(Boolean).join("\n\n");
  const questions = applicationQuestions(post.questions);
  const eeoc = array(post.eeoc_sections).map(item => {
    const obj = record(item); return obj ? join([postingHtmlToText(str(obj.description)), applicationQuestions(obj.questions)]) : "";
  }).filter(Boolean).join("\n\n");
  const applicationDetails = join([questions && `Application questions\n\n${questions}`, eeoc && `Voluntary self-identification\n\n${eeoc}`, post.application_deadline ? `Application deadline: ${str(post.application_deadline)}` : ""]);
  const description = join([postingHtmlToText(str(post.introduction)), postingHtmlToText(str(post.content)), salary && `Compensation\n\n${salary}`, postingHtmlToText(str(post.conclusion)), post.include_ai_disclaimer ? postingHtmlToText(str(post.ai_disclaimer)) : "", applicationDetails && `Application details\n\n${applicationDetails}`]);
  return { title: str(post.title), description, location: str(post.job_post_location), datePosted: str(post.published_at), method: "Greenhouse complete public posting data", payRange: payRanges.filter(pay=>str(pay.min) && str(pay.max)).map(pay => `${str(pay.min)} - ${str(pay.max)}`).join("; ") || payFromText(description).payRange, payBasis: /annual/i.test(salary) ? "Annual" : /hourly|per hour/i.test(salary) ? "Hourly" : "", applicationDetails };
}

async function finalized(candidate: Candidate, sourceUrl: string, retrievedAt: string): Promise<ImportedJobPosting> {
  const description = clean(candidate.description);
  const title = postingHtmlToText(candidate.title);
  if (!title || !description || /^(?:not found|page not found|access denied|just a moment|careers)$/i.test(title)) throw new PostingImportError("The employer returned a page shell, sign-in wall, or blocked page instead of a full job posting.");
  // Check role and qualification content within the complete source field. Workday may
  // publish that field as a single line, so line count is not evidence of completeness.
  if (!/(?:responsibilit|what you|you will|you’ll|you'll|the role|this role|you.*doing|job details)/i.test(description) || !/(?:experience|qualification|requirement|skills)/i.test(description)) throw new PostingImportError("The source returned only a summary. Import requires the complete employer description, responsibilities, and qualifications.");
  if (candidate.validThrough && Number.isFinite(Date.parse(candidate.validThrough)) && Date.parse(candidate.validThrough) < Date.parse(retrievedAt)) throw new PostingImportError("The employer's posted application period has ended. This listing cannot be verified as current.");
  const pay = payFromText(description);
  const metadata = join([title, candidate.location ? `Location: ${candidate.location}` : "", candidate.datePosted ? `Posted: ${candidate.datePosted}` : "", candidate.employmentType ? `Employment type: ${candidate.employmentType}` : "", candidate.validThrough ? `Valid through: ${candidate.validThrough}` : "", `Employer posting: ${sourceUrl}`]);
  const text = join([metadata, description]);
  if (text.length > MAX_DESCRIPTION) throw new PostingImportError("This posting exceeds the 60,000-character import limit. It was not truncated or saved.", 413);
  const hashBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const hash = [...new Uint8Array(hashBytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  return { text, posting: { title, sourceUrl, location: candidate.location ?? "", datePosted: candidate.datePosted ?? "", payRange: candidate.payRange || pay.payRange, payBasis: candidate.payBasis || pay.payBasis, retrievedAt, method: candidate.method, wordCount: text.split(/\s+/).filter(Boolean).length, hash, status: "full", ...(candidate.applicationDetails ? { applicationDetails: candidate.applicationDetails } : {}) } };
}

export async function extractJobPosting(html: string, sourceUrl: string, retrievedAt = new Date().toISOString()): Promise<ImportedJobPosting> {
  supportedPostingUrl(sourceUrl);
  const pageScripts = scripts(html);
  for (const script of pageScripts) {
    const apple = assignedObject(script.text, "window.__staticRouterHydrationData");
    if (apple) { const candidate = appleCandidate(apple); if (candidate) return finalized(candidate, sourceUrl, retrievedAt); }
    const greenhouse = assignedObject(script.text, "window.__remixContext");
    if (greenhouse) { const candidate = greenhouseCandidate(greenhouse); if (candidate) return finalized(candidate, sourceUrl, retrievedAt); }
  }
  const job = pageScripts.filter(script => /application\/ld\+json/i.test(script.attrs)).flatMap(script => jsonLdPostings(parseJson(script.text))).find(post => str(post.title) && str(post.description));
  if (job) {
    let description = postingHtmlToText(str(job.description));
    let payRange: string | undefined, payBasis: string | undefined;
    for (const script of pageScripts) {
      const appData = assignedObject(script.text, "window.__appData"), posting = record(appData?.posting);
      if (!posting) continue;
      if (posting.isListed === false || posting.isConfidential === true) throw new PostingImportError("This Ashby listing is no longer publicly listed.");
      if (str(posting.title) !== str(job.title) || !str(posting.descriptionHtml)) throw new PostingImportError("The posting's public data does not match its job description.");
      const salary = str(posting.compensationTierSummary) || str(posting.scrapeableCompensationSalarySummary);
      description = join([postingHtmlToText(str(posting.descriptionHtml)), salary && `Compensation\n\n${salary}`, section("Compensation and benefits", posting.compensationPhilosophyHtml), section("Application instructions", posting.applicationLimitCalloutHtml), posting.applicationDeadline ? `Application deadline: ${str(posting.applicationDeadline)}` : ""]);
      payRange = str(posting.scrapeableCompensationSalarySummary) || payFromText(description).payRange;
    }
    const baseSalary = record(job.baseSalary), salaryValue = record(baseSalary?.value);
    const unit = str(salaryValue?.unitText).toUpperCase();
    if (unit === "YEAR") payBasis = "Annual";
    else if (unit === "HOUR") payBasis = "Hourly";
    else if (unit === "MONTH") payBasis = "Monthly";
    return finalized({ title: str(job.title), description, location: locations(job.jobLocation), datePosted: str(job.datePosted), validThrough: str(job.validThrough), employmentType: str(job.employmentType), method: "Complete employer JobPosting structured data", payRange, payBasis }, sourceUrl, retrievedAt);
  }
  // PageUp exposes the full role in a dedicated server-rendered details container.
  if (new URL(sourceUrl).hostname === "careers.pageuppeople.com") {
    const body = elementWithAttribute(html, "id", "job-details");
    const header = elementWithAttribute(html, "id", "job-content");
    const title = postingHtmlToText(/<h2\b[^>]*>([^]*?)<\/h2>/i.exec(header)?.[1] || "");
    const location = postingHtmlToText(elementWithAttribute(header, "class", "location"));
    const datePosted = /<time\b[^>]*datetime=["']([^"']+)/i.exec(header)?.[1] || "";
    const closing = /Applications close:<\/b>([^]*?)<\/p>/i.exec(header)?.[1] || "";
    const closeDate = /<time\b[^>]*datetime=["']([^"']+)/i.exec(closing)?.[1];
    if (body && title) return finalized({title, description:postingHtmlToText(body),location,datePosted,validThrough:closeDate,method:"Complete PageUp employer job-details element"}, sourceUrl, retrievedAt);
  }
  // SuccessFactors exposes a complete schema.org description element containing many nested spans.
  const url = new URL(sourceUrl);
  if (["careers.acuityinc.com", "careers.qsc.com"].includes(url.hostname)) {
    const description = postingHtmlToText(elementWithAttribute(html, "itemprop", "description"));
    if (description) {
      const title = postingHtmlToText(elementWithAttribute(html, "itemprop", "title"));
      const location = ["addressLocality", "addressRegion", "addressCountry"].map(key => elementWithAttribute(html, "itemprop", key)).filter(Boolean).join(", ");
      const datePosted = elementWithAttribute(html, "itemprop", "datePosted");
      return finalized({ title, description, location, datePosted, method: "Complete SuccessFactors job description element" }, sourceUrl, retrievedAt);
    }
  }
  throw new PostingImportError("The employer did not expose a complete readable posting in this response. Nothing was imported. Open the original posting to check availability; a summary cannot be substituted for the full description.");
}

async function fetchPublic(url: URL, accept: string): Promise<{ body: string; url: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MAX_FETCH_MS);
  try {
    let current = url;
    for (let redirects = 0; redirects <= 3; redirects++) {
      supportedPostingUrl(current.href);
      const response = await fetch(current.href, { method: "GET", redirect: "manual", signal: controller.signal, headers: { Accept: accept, "User-Agent": "JobSearchStudio/1.0 (public employer posting import)" } });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const target = response.headers.get("Location");
        if (!target) throw new PostingImportError("The employer returned an incomplete redirect.");
        current = supportedPostingUrl(new URL(target, current).href);
        await response.body?.cancel();
        continue;
      }
      if (!response.ok) throw new PostingImportError(response.status === 404 || response.status === 410 ? "The employer posting is no longer available." : `The employer blocked or could not serve this public posting (HTTP ${response.status}). Nothing was imported.`);
      const contentType = response.headers.get("Content-Type") ?? "";
      if (!/(?:text\/html|application\/(?:json|ld\+json|xhtml\+xml))/i.test(contentType)) throw new PostingImportError("The employer did not return a job-posting page or public posting data.");
      if (Number(response.headers.get("Content-Length") ?? 0) > MAX_RESPONSE_BYTES) throw new PostingImportError("The employer response is too large to import safely.", 413);
      if (!response.body) throw new PostingImportError("The employer returned an empty response.");
      const reader = response.body.getReader(), chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const result = await reader.read();
        if (result.done) break;
        total += result.value.byteLength;
        if (total > MAX_RESPONSE_BYTES) { await reader.cancel(); throw new PostingImportError("The employer response exceeded the import size limit. Nothing was truncated or saved.", 413); }
        chunks.push(result.value);
      }
      const bytes = new Uint8Array(total); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      return { body: new TextDecoder().decode(bytes), url: current.href };
    }
    throw new PostingImportError("The employer returned too many redirects. Use the final public posting URL.");
  } catch (error) {
    if (error instanceof PostingImportError) throw error;
    throw new PostingImportError(controller.signal.aborted ? "The employer did not respond within 15 seconds. No partial posting was saved." : "The public employer posting could not be retrieved. Nothing was imported.");
  } finally { clearTimeout(timeout); }
}

export async function importJobPosting(input: string): Promise<ImportedJobPosting> {
  const url = supportedPostingUrl(input);
  let originalError: unknown;
  try { const page = await fetchPublic(url, "text/html,application/xhtml+xml"); return await extractJobPosting(page.body, page.url); }
  catch (error) { originalError = error; }
  // Greenhouse's documented public board API is a read-only fallback, not an authentication bypass.
  const greenhouse = ["job-boards.greenhouse.io", "boards.greenhouse.io"].includes(url.hostname) ? /^\/([a-z0-9_-]+)\/jobs\/(\d+)\/?$/i.exec(url.pathname) : undefined;
  if (greenhouse) {
    try {
      const endpoint = supportedPostingUrl(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(greenhouse[1])}/jobs/${greenhouse[2]}?questions=true`);
      const data = await fetchPublic(endpoint, "application/json"), post = record(parseJson(data.body));
      if (!post || !str(post.title) || !str(post.content) || String(post.id) !== greenhouse[2]) throw new PostingImportError("Greenhouse returned incomplete public posting data.");
      const applicationDetails = applicationQuestions(post.questions);
      const description = join([postingHtmlToText(str(post.content)), applicationDetails && `Application details\n\n${applicationDetails}`]);
      return await finalized({ title: str(post.title), description, location: str(record(post.location)?.name), datePosted: str(post.first_published), method: "Greenhouse full public boards API content", applicationDetails }, url.href, new Date().toISOString());
    } catch (error) { if (error instanceof PostingImportError && error.statusCode === 413) throw error; }
  }
  throw originalError;
}

/** Bounded read-only discovery context. This is never accepted as a full posting. */
export async function readPublicEmployerPage(input:string){
  const page=await fetchPublic(supportedPostingUrl(input),"text/html,application/xhtml+xml");
  const linked=page.body.replace(/(<a\b[^>]*\bhref\s*=\s*)(["'])([^]*?)\2/gi, (whole,prefix:string,quote:string,href:string)=>{
    try{const target=new URL(decodeEntities(href),page.url);if(target.protocol!=="https:" || target.username || target.password)return whole;return `${prefix}${quote}${target.href.replaceAll('"','&quot;')}${quote}`;}catch{return whole;}
  });
  return {url:page.url,text:postingHtmlToText(linked).slice(0,60000)};
}

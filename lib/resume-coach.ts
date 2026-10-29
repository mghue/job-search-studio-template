import type { CareerEntry } from "./career";
import { matchingCareerEvidence, type SkillComparison } from "./skill-overlap";

export const bulletPattern = /^\s*[-•*]\s+/;
const actionPattern = /^(?:led|managed|built|developed|designed|delivered|implemented|automated|coordinated|configured|commissioned|resolved|maintained|trained|produced|supported|created|improved|reduced|increased|oversaw|operated|installed|directed|launched|standardized|supervised|planned|executed|engineered|integrated|optimized|deployed|organized|tested|documented)\b/i;
export function resumeBullets(resume: string) {
  return resume.split("\n").map((line, index) => ({ line, index, text: line.replace(bulletPattern, "").trim() })).filter(row => bulletPattern.test(row.line));
}
export function bulletChecks(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return [
    { label: "Start with a clear action", passed: actionPattern.test(text.trim()), help: "Describe what you personally did with a specific action verb." },
    { label: "Keep the bullet readable", passed: words >= 6 && words <= 45, help: "Aim for 6–45 words; keep one main accomplishment per bullet." },
    { label: "Show concrete scope or impact", passed: /\d|\b(?:across|resulting|resulted|enabling|enabled|reducing|reduced|improved|increased|saved|eliminated|standardized|prevented)\b/i.test(text), help: "Use a confirmed scale, result or outcome when available. Numbers are optional." },
    { label: "Remove stock phrases", passed: !/\b(?:responsible for|duties included|results[- ]driven|team player|hard[- ]working|go[- ]getter|synergy)\b/i.test(text), help: "Replace generic claims with actions and examples." },
  ];
}
export function analyzeResume(resume: string) {
  const bullets = resumeBullets(resume);
  const words = resume.trim().split(/\s+/).filter(Boolean).length;
  const checks = [
    { label: "Contact email", passed: /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(resume), help: "Include an email recruiters can use." },
    { label: "Experience heading", passed: /^(?:professional |work |relevant )?experience\s*:?\s*$/im.test(resume), help: "Use a conventional Experience heading." },
    { label: "Skills heading", passed: /^(?:(?:technical|core|professional) )?skills\s*:?\s*$/im.test(resume), help: "Keep relevant technical skills easy to locate." },
    { label: "Education or certifications heading", passed: /^(?:education(?: and certifications)?|certifications(?: and education)?|credentials)\s*:?\s*$/im.test(resume), help: "Use a recognizable heading for education or credentials." },
    { label: "Work dates present", passed: /\b(?:19|20)\d{2}\b/.test(resume), help: "Check that each position has accurate employment dates." },
    { label: "Readable accomplishment bullets", passed: bullets.length > 0, help: "Use a hyphen or bullet for each accomplishment." },
    { label: "Clear action verbs", passed: bullets.length > 0 && bullets.filter(b => actionPattern.test(b.text)).length / bullets.length >= .7, help: "Start at least 70% of bullets with specific actions." },
    { label: "Concrete scope or outcomes", passed: bullets.some(b => bulletChecks(b.text)[2].passed), help: "Include real scope or outcomes in your accomplishments." },
    { label: "Focused length", passed: words >= 150 && words <= 1000, help: "Review drafts outside 150–1,000 words. Senior roles may need more detail." },
    { label: "Concise bullets", passed: bullets.length > 0 && bullets.every(b => b.text.split(/\s+/).length <= 45), help: "Split or tighten bullets longer than 45 words." },
    { label: "No unfinished placeholders", passed: !/\[(?:insert|add|metric|number|result|name|date|company)[^\]]*\]|\b(?:TBD|TODO|XXX)\b/i.test(resume), help: "Replace placeholders with confirmed facts or remove them." },
    { label: "Plain text structure", passed: !/\t|\|.*\||<\/?(?:table|img|div)\b/i.test(resume), help: "Use simple text sections instead of columns or embedded markup." },
  ];
  return { words, bullets, checks, score: resume.trim() ? Math.round(checks.filter(c => c.passed).length / checks.length * 100) : null };
}
export function evidenceForMissingSkills(comparison: SkillComparison[], entries: CareerEntry[]) {
  return comparison.filter(term => !term.resumeHits.length).map(term => ({ term, entries: matchingCareerEvidence(entries,term) }));
}

export function contentDiagnostics(resume:string) {
  const bullets=resumeBullets(resume);
  const seen=new Map<string,number>();
  const openings=new Map<string,number>();
  for(const b of bullets){const verb=b.text.split(/\s+/)[0]?.toLowerCase();if(verb)openings.set(verb,(openings.get(verb)||0)+1);}
  const punctuated=bullets.filter(b=>/[.!?]$/.test(b.text)).length;
  return bullets.map(b=>{
    const issues=bulletChecks(b.text).filter(c=>!c.passed).map(c=>c.label);
    const key=b.text.toLowerCase().replace(/\s+/g," ");
    if(seen.has(key))issues.push(`Duplicates line ${seen.get(key)!+1}`);else seen.set(key,b.index);
    if((openings.get(b.text.split(/\s+/)[0]?.toLowerCase())||0)>=4)issues.push("Repeated opening verb in 4+ bullets");
    if(punctuated>0 && punctuated<bullets.length && !/[.!?]$/.test(b.text))issues.push("Punctuation differs from other bullets");
    return {...b,issues};
  }).filter(b=>b.issues.length>0);
}
/** Apply only to the exact line reviewed; other occurrences remain untouched. */
export function replaceResumeBullet(resume: string, index: number, original: string, replacement: string) {
  const lines = resume.split("\n");
  if (lines[index] !== original || !bulletPattern.test(original)) throw new Error("This bullet changed. Select it again before applying your edit.");
  const text = replacement.trim().replace(bulletPattern, "");
  if (!text || /[\r\n]/.test(text) || text.length > 1500) throw new Error("Enter one bullet of 1–1,500 characters.");
  lines[index] = `${original.match(bulletPattern)![0]}${text}`;
  const updated = lines.join("\n");
  if (updated.length > 20000) throw new Error("This edit exceeds the resume's 20,000-character limit.");
  return updated;
}

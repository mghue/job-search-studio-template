import type { ApplicationDraft, CareerEntry, CareerWorkspace } from "./career";
import { findSkillHits, matchingCareerEvidence, type SkillComparison } from "./skill-overlap";

const headingAliases: Record<string,string> = {
  "summary":"Summary", "professional summary":"Summary", "profile":"Summary",
  "experience":"Experience", "professional experience":"Experience", "work experience":"Experience", "relevant experience":"Experience", "employment history":"Experience", "career history":"Experience",
  "skills":"Skills", "technical skills":"Skills", "core skills":"Skills", "professional skills":"Skills", "technical expertise":"Skills", "core competencies":"Skills", "areas of expertise":"Skills",
  "education":"Education", "certifications":"Certifications", "professional certifications":"Certifications", "credentials":"Certifications", "licenses and certifications":"Certifications", "education and certifications":"Education and Certifications", "education & certifications":"Education and Certifications", "certifications and education":"Education and Certifications", "certifications & education":"Education and Certifications",
  "projects":"Projects", "selected projects":"Projects", "project portfolio":"Projects", "achievements":"Achievements",
};
export function atsHeading(line: string) {
  const plain = line.trim().replace(/^#{1,6}\s+/, "").replace(/:$/, "").replace(/^\*\*(.*?)\*\*$/, "$1").trim().toLowerCase();
  return headingAliases[plain];
}
export function parseResumeText(resume: string, profile: CareerWorkspace["profile"]) {
  const lines = resume.split(/\r?\n/);
  const top = lines.slice(0,12).join("\n");
  const sections: {heading: string; line: number; text: string}[] = [];
  let current = {heading: "Contact / introduction", line: 1, text: ""};
  for (let index=0; index<lines.length; index++) {
    const heading = atsHeading(lines[index]);
    if (heading) { if(current.text.trim() || current.heading!=="Contact / introduction") sections.push(current); current={heading,line:index+1,text:""}; }
    else current.text += `${current.text ? "\n" : ""}${lines[index]}`;
  }
  if(current.text.trim() || current.heading!=="Contact / introduction") sections.push(current);
  const normalize = (s:string) => s.toLowerCase().replace(/\s+/g," ").trim();
  return {
    name: profile.name && normalize(top).includes(normalize(profile.name)) ? profile.name : "Not matched to your profile near the top",
    emails: [...new Set(resume.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || [])],
    phones: [...new Set(resume.match(/(?:\+1[ .-]?)?(?:\(\d{3}\)|\b\d{3})[ .-]?\d{3}[ .-]\d{4}\b/g) || [])],
    dates: [...new Set(resume.match(/\b(?:19|20)\d{2}\b/g) || [])],
    sections,
  };
}
export type CleanupOption = "headings" | "bullets" | "spacing";
export function cleanAtsText(resume: string, options: CleanupOption[]) {
  const changes: {line:number; before:string; after:string}[] = [];
  const text = resume.split("\n").map((before,index)=>{
    let after=before;
    if(options.includes("spacing")) after=after.replace(/\r$/,"").replace(/\u00a0/g," ").replace(/[ \t]+$/,"");
    if(options.includes("headings")) after=atsHeading(after) || after;
    if(options.includes("bullets")) after=after.replace(/^(\s*)[•●▪◦‣]\s*/,"$1- ");
    if(before!==after) changes.push({line:index+1,before,after});
    return after;
  }).join("\n");
  return {text, changes};
}
export function atsKeywordRows(draft: ApplicationDraft, terms: SkillComparison[], entries: CareerEntry[]) {
  return terms.map(term=>{
    const requirements=(draft.requirements || []).filter(r=>findSkillHits(r.text,term).length>0);
    const importance=requirements.some(r=>r.importance==="Required") ? "Required" : requirements.some(r=>r.importance==="Preferred") ? "Preferred" : requirements.length ? "Responsibility" : "Unclassified";
    const evidence=matchingCareerEvidence(entries,term);
    const contexts=term.postingHits.slice(0,2).map(hit=>{
      const posting=draft.jobDescription || "";
      const start=posting.lastIndexOf("\n",hit.start-1)+1;
      const end=posting.indexOf("\n",hit.end);
      return posting.slice(start,end===-1?undefined:end).slice(0,600);
    });
    const weight=importance==="Required"?3:importance==="Preferred"?1:2;
    return {term, importance, requirements, evidence, contexts, weight};
  }).sort((a,b)=>Number(Boolean(a.term.resumeHits.length))-Number(Boolean(b.term.resumeHits.length)) || b.weight-a.weight || a.term.label.localeCompare(b.term.label));
}
export function atsAudit(draft: ApplicationDraft, profile: CareerWorkspace["profile"], terms: SkillComparison[], entries: CareerEntry[]) {
  const parsed=parseResumeText(draft.resume,profile);
  const rows=atsKeywordRows(draft,terms,entries);
  const required=(draft.requirements || []).filter(r=>r.importance==="Required");
  const unresolved=required.filter(r=>r.match!=="Supported");
  const checks = [
    {id:"text", label:"Resume text available", passed:Boolean(draft.resume.trim()), priority:"High", fix:"Add your resume text before optimizing."},
    {id:"name", label:"Profile name near the top", passed:parsed.name===profile.name && Boolean(profile.name), priority:"High", fix:"Put your full name in the first lines of the resume body."},
    {id:"email", label:"Contact email near the top", passed:/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(draft.resume.split("\n").slice(0,12).join("\n")), priority:"High", fix:"Include your contact email in the resume body near your name."},
    {id:"experience", label:"Recognizable experience section", passed:parsed.sections.some(s=>s.heading==="Experience"), priority:"High", fix:"Use an Experience heading with employer, full job title and dates beneath it."},
    {id:"dates", label:"Employment date ranges detected", passed:/\b(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+|\d{1,2}\/)?(?:19|20)\d{2}\s*[-–—]\s*(?:present|current|(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+|\d{1,2}\/)?(?:19|20)\d{2})\b/i.test(parsed.sections.filter(s=>s.heading==="Experience").map(s=>s.text).join("\n")), priority:"Medium", fix:"Use clear employment ranges such as March 2025 – Present. Review every role's dates manually."},
    {id:"columns", label:"No apparent table or column markup", passed:!/^.*\|.*\|.*$|\t\S|<\/?(?:table|td|th)\b/im.test(draft.resume), priority:"High", fix:"Review lines with pipes, tabs or table markup. Reformat into one column; preserve each employer, title and date."},
    {id:"characters", label:"No corrupted text characters", passed:!/[\uFFFD\u0000]/.test(draft.resume), priority:"High", fix:"Correct replacement or null characters using your original source."},
    {id:"spaced", label:"No spaced-out section headings", passed:!/^\s*(?:[A-Z]\s+){5,}[A-Z]\s*$/m.test(draft.resume), priority:"Medium", fix:"Write headings as normal words instead of letters separated by spaces."},
    {id:"placeholders", label:"No obvious unfinished placeholders", passed:! /\[(?:insert|add|metric|number|result|name|date|company)[^\]]*\]|\b(?:TBD|TODO|XXX)\b/i.test(draft.resume), priority:"High", fix:"Replace placeholders with confirmed information or remove them."},
  ];
  const fullPosting=draft.jobDescriptionKind==="Full posting" && Boolean(draft.jobDescription?.trim());
  return {parsed,rows,required,unresolved,checks,fullPosting,score:draft.resume.trim()?Math.round(checks.filter(c=>c.passed).length/checks.length*100):null};
}
export function atsRevisionPlan(draft: ApplicationDraft, audit: ReturnType<typeof atsAudit>) {
  const lines=[`Optimize the saved resume for ${draft.company}: ${draft.role}. Draft ID: ${draft.id}.`,"Read the complete employer posting, career evidence and open requests. Keep confirmed job titles, dates, credentials and metrics accurate. Replace or improve existing wording instead of stuffing keywords. Never turn a job requirement into candidate experience.",
    ...(!audit.fullPosting?["FIRST: Import and confirm the full employer posting; do not tailor from the current summary."]:[]),
    "TEXT FIXES",...audit.checks.filter(c=>!c.passed).map(c=>`${c.priority}: ${c.fix}`),
    "REQUIRED QUALIFICATIONS TO REVIEW",...audit.unresolved.slice(0,8).map(r=>`${r.match}: ${r.text.slice(0,180)}. Evidence IDs: ${r.evidenceIds.join(", ") || "None"}.`),
    "MISSING DETECTED TERMS",...audit.rows.filter(r=>!r.term.resumeHits.length).slice(0,15).map(r=>`${r.term.label} (${r.importance}). ${r.evidence.length?`Review career evidence IDs: ${r.evidence.slice(0,2).map(e=>e.id).join(", ")}. Use only its documented scope.`:"No matching usable wiki entry. Ask for a real example; do not claim proficiency."}`),
    "Return a focused revision with notes on remaining gaps. Keep In review. Do not submit an application."];
  const closing=lines.pop()!;
  const included:string[]=[];
  for(const line of lines){if([...included,line,closing].join("\n").length>3900)break;included.push(line);}
  return [...included,"For any omitted items, read the full saved requirement review and keyword analysis.",closing].join("\n");
}

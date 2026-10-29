import type { JobRequirement } from "./career";

export type RequirementCandidate={text:string;importance:JobRequirement["importance"];line:number};
const normalized=(s:string)=>s.toLowerCase().replace(/\s+/g," ").replace(/[.!:;]+$/,"").trim();
/** Conservative local extraction; never assess support or silently replace review. */
export function extractRequirementCandidates(posting:string, existing:JobRequirement[]=[]):RequirementCandidate[] {
  const seen=new Set(existing.map(r=>normalized(r.text)));
  const candidates:RequirementCandidate[]=[];
  let section:JobRequirement["importance"]|null=null;
  for (const [index,raw] of posting.split(/\r?\n/).entries()) {
    const line=raw.trim().replace(/^#{1,6}\s*/,"").replace(/^\*\*(.*?)\*\*$/, "$1");
    if(!line) continue;
    const short=line.length<130;
    if(short && /^(?:(?:minimum|required|basic|essential)\s+qualifications?|(?:what you(?:'|’)ll need)|requirements?)\s*:?$/i.test(line)) {section="Required";continue;}
    if(short && /^(?:(?:preferred|additional|desired|bonus)\s+qualifications?|(?:nice to have)|bonus skills?)\s*:?$/i.test(line)) {section="Preferred";continue;}
    if(short && /^(?:responsibilities|(?:key|job|your) responsibilities|what you(?:'|’)ll do|duties|the role)\s*:?$/i.test(line)) {section="Responsibility";continue;}
    if(short && /^(?:benefits|compensation|salary|about(?: us| the company)?|equal opportunity|how to apply|application process)\s*:?$/i.test(line)) {section=null;continue;}
    const text=line.replace(/^(?:[-•*▪●]|\d+[.)])\s+/,"");
    const inline=/^(?:required|minimum|preferred|desired|responsibility|responsibilities)\s*:/i.test(text);
    if((!section && !inline) || text.length<15 || text.length>1200 || /https?:\/\/|@/.test(text))continue;
    const key=normalized(text);
    if(seen.has(key))continue;
    seen.add(key);
    candidates.push({text,importance:/^(?:preferred|desired)\s*:/i.test(text)?"Preferred":/^(?:required|minimum)\s*:/i.test(text)?"Required":section ?? "Responsibility",line:index+1});
    if(candidates.length>=50)break;
  }
  return candidates;
}
export function appendRequirements(existing:JobRequirement[], candidates:RequirementCandidate[]) {
  const seen=new Set(existing.map(r=>normalized(r.text)));
  const added:JobRequirement[]=[];
  for(const candidate of candidates) {
    if(existing.length+added.length>=50)break;
    if(!candidate.text.trim() || candidate.text.length>1200 || seen.has(normalized(candidate.text)))continue;
    seen.add(normalized(candidate.text));
    added.push({id:crypto.randomUUID(),text:candidate.text,importance:candidate.importance,match:"Unreviewed",evidenceIds:[],note:`Extracted from saved posting line ${candidate.line}. Classification reviewed by owner; evidence assessment pending.`});
  }
  return {requirements:[...existing,...added],added:added.length};
}

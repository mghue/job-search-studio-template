"use client";
import { useState, type ReactNode } from "react";
import { Clipboard, Plus, Trash2 } from "lucide-react";
import { matchStates, type ApplicationDraft, type CareerEntry, type JobRequirement } from "../lib/career";
import { applicationBrief, usableEvidence } from "../lib/tailoring";
import { highlightsForText, type SkillComparison } from "../lib/skill-overlap";
import { SkillHighlights } from "./skill-highlights";
import { atsHeading } from "../lib/ats";
export function CareerRequirements({ draft, entries, name, update, copy }: {draft: ApplicationDraft; entries: CareerEntry[]; name: string; update: (v: Partial<ApplicationDraft>) => void; copy: (s: string) => void}) {
 const [evidenceQuery, setEvidenceQuery] = useState("");
 const rows = draft.requirements || [];
 const eligible = entries.filter(usableEvidence);
 const available = eligible.filter(e => `${e.title} ${e.body} ${e.tags.join(" ")}`.toLowerCase().includes(evidenceQuery.toLowerCase()));
 const change = (id: string, patch: Partial<JobRequirement>) => update({requirements: rows.map(r => r.id === id ? {...r, ...patch, ...(patch.text!==undefined && patch.text!==r.text ? {match:"Unreviewed" as const} : {})} : r)});
 const supported = rows.filter(r => r.match === "Supported").length;
 const unresolved = rows.filter(r => r.match !== "Supported").length;
 return <section className="career-requirements">
  <div className="requirement-heading"><div><span className="eyebrow">ROLE → EVIDENCE → APPLICATION</span><h2>Build your case for this role.</h2><p>Save the employer’s requirements, connect your experience and make the remaining questions visible.</p></div><button className="button dark" disabled={!rows.length || draft.jobDescriptionKind !== "Full posting"} onClick={() => copy(applicationBrief(draft, entries, name))}><Clipboard size={15}/> Copy mapped brief</button></div>
  <div className="requirement-summary"><span><b>{supported}</b> supported</span><span><b>{rows.filter(r => r.match === "Partial").length}</b> partial</span><span><b>{rows.filter(r => r.match === "Gap").length}</b> gaps</span><span><b>{rows.filter(r => r.match === "Unreviewed").length}</b> to review</span></div>
  <p className="career-help">These are your evidence assessments, not an automated hiring score. {unresolved ? `${unresolved} requirement${unresolved === 1 ? " needs" : "s need"} more review.` : rows.length ? "Review the linked evidence before using it." : "Add requirements to begin."}</p>
  <div className="career-form-pair"><label>Posting last checked<input type="date" value={draft.checkedOn || ""} onChange={e => update({checkedOn:e.target.value})}/></label><div className="requirement-source-note">Use the employer link above to recheck availability. Recording a date does not verify a listing.</div></div>
  <label>Complete employer job description<textarea rows={6} maxLength={60000} placeholder="Import the complete employer posting in Application Review, or paste its full text there." value={draft.jobDescription || ""} onChange={e => update({jobDescription:e.target.value,jobPosting:undefined,jobDescriptionKind:"Saved summary / unverified",status:"In review"})}/></label>
  <div className="requirement-toolbar"><label>Find evidence to link<input value={evidenceQuery} onChange={e => setEvidenceQuery(e.target.value)} placeholder="Employer, project, leadership…"/></label><button className="button outline" disabled={rows.length >= 50} onClick={() => update({requirements:[...rows,{id:crypto.randomUUID(),text:"New requirement",importance:"Required",match:"Unreviewed",evidenceIds:[],note:""}]})}><Plus size={15}/> Add requirement</button></div>
  <div className="requirement-list">{rows.map((r,i) => <article key={r.id} className="requirement-card">
   <div className="requirement-row-top"><span>REQUIREMENT {String(i+1).padStart(2,"0")}</span><button className="icon-button" aria-label={`Remove requirement ${i+1}`} onClick={() => update({requirements:rows.filter(x=>x.id!==r.id)})}><Trash2 size={15}/></button></div>
   <label>What the role needs<textarea rows={2} maxLength={1200} value={r.text} onChange={e=>change(r.id,{text:e.target.value})}/></label>
   <div className="career-form-pair"><label>Type<select value={r.importance} onChange={e=>change(r.id,{importance:e.target.value as JobRequirement["importance"]})}>{["Required","Preferred","Responsibility"].map(s=><option key={s}>{s}</option>)}</select></label><label>Evidence assessment<select value={r.match} onChange={e=>change(r.id,{match:e.target.value as JobRequirement["match"]})}>{matchStates.map(s=><option key={s} disabled={s==="Supported" && !r.evidenceIds.some(id=>eligible.some(e=>e.id===id))}>{s}</option>)}</select></label></div>
   <div className="requirement-linked">{r.evidenceIds.map(id=>{const e=entries.find(x=>x.id===id);return <div key={id}><strong>{e?.title || "Missing evidence"}</strong><small>{e?.status || "Needs review"}</small><p>{e?.body}</p><button className="text-button" onClick={()=>change(r.id,{evidenceIds:r.evidenceIds.filter(x=>x!==id),match:r.match==="Supported" ? "Unreviewed" : r.match})}>Unlink</button></div>})}</div>
   <label>Link a career record<select value="" disabled={r.evidenceIds.length>=20} onChange={e=>{if(e.target.value)change(r.id,{evidenceIds:[...r.evidenceIds,e.target.value]});}}><option value="">Choose confirmed or resume-supported evidence</option>{available.filter(e=>!r.evidenceIds.includes(e.id)).map(e=><option key={e.id} value={e.id}>{e.title} · {e.status}</option>)}</select></label>
   <label>Fit, limits and next question<textarea rows={3} maxLength={3000} value={r.note} onChange={e=>change(r.id,{note:e.target.value})} placeholder="Explain the match precisely. What still needs confirmation?"/></label>
  </article>)}</div>
 </section>;
}
export function CareerDocumentPreview({text,candidateName="",skillComparison=[]}:{text:string;candidateName?:string;skillComparison?:SkillComparison[]}) {
 const normalizedName=candidateName.trim().toLocaleLowerCase();
 const isCandidateName=(line:string)=>!!normalizedName && line.toLocaleLowerCase()===normalizedName;
 const pages:string[][]=[[]];
 for(const raw of text.split("\n")) {
  const line=raw.trim(); if(!line)continue;
  if(isCandidateName(line) && pages[pages.length-1].length) pages.push([line]);
  else pages[pages.length-1].push(line);
 }
 const date=/\|.*(?:19|20)\d{2}.*(?:Present|(?:19|20)\d{2})/;
 const marked=(text:string)=><SkillHighlights text={text} ranges={highlightsForText(text,skillComparison)}/>;
 const label=(line:string)=>{
  const colon=line.indexOf(":");
  if(colon<=0 || colon>=54)return marked(line);
  const ranges=highlightsForText(line,skillComparison),split=colon+1;
  return <><strong><SkillHighlights text={line.slice(0,split)} ranges={ranges.filter(hit=>hit.end<=split)}/></strong><SkillHighlights text={line.slice(split)} ranges={ranges.filter(hit=>hit.start>=split).map(hit=>({...hit,start:hit.start-split,end:hit.end-split}))}/></>;
 };
 function content(lines:string[],page:number) {
  const nodes:ReactNode[]=[];
  for(let i=0;i<lines.length;i++) {
   const line=lines[i];
   if(i===0 && isCandidateName(line)) {nodes.push(page===0 ? <h1 key={i}>{line}</h1> : <div className="resume-continuation" aria-hidden="true" key={i}>{line}</div>);continue;}
   if(i===1 && page===0 && /^[A-Z &/|,0-9–-]+$/.test(line)) {nodes.push(<p className="resume-tagline" key={i}>{marked(line)}</p>);continue;}
   if(atsHeading(line) || (/^[A-Z &/|→,0-9–-]+$/.test(line) && line.length<110)) {nodes.push(<h2 key={i}>{marked(line)}</h2>);continue;}
   if(!atsHeading(line) && !/^[•-] /.test(line) && !line.includes(":") && !!lines[i+1] && date.test(lines[i+2] || "")) {
    nodes.push(<header className="resume-employment-header" key={i}><h3>{marked(line)}</h3><p className="resume-role">{marked(lines[i+1])}</p><p className="resume-date">{lines[i+2]}</p></header>);i+=2;continue;
   }
   if(/^[•-] /.test(line)) {
    const items:string[]=[line.slice(2)];const key=i;
    while(/^[•-] /.test(lines[i+1] || ""))items.push(lines[++i].slice(2));
    nodes.push(<ul className="resume-bullets" key={key}>{items.map((item,j)=><li key={j}>{label(item)}</li>)}</ul>);continue;
   }
   if(date.test(line)) {nodes.push(<p className="resume-date" key={i}>{line}</p>);continue;}
   if(i<4 && page===0) {nodes.push(<p className="resume-contact" key={i}>{line}</p>);continue;}
   nodes.push(<p key={i}>{label(line)}</p>);
  }
  return nodes;
 }
 return <article className="resume-sheet" aria-label="Resume preview">{pages.map((lines,page)=><section className="resume-page" aria-label={`Resume section ${page+1}`} key={page}>{content(lines,page)}</section>)}</article>;
}

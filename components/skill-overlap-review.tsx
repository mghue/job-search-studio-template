"use client";

import { useState } from "react";
import type { JobRequirement } from "../lib/career";
import { customSkillTerms, type SkillComparison } from "../lib/skill-overlap";

export function SkillOverlapReview({ enabled, onToggle, comparison, customTerms, onCustomTerms, onAddEvidence, onLocate, requirements, editing, hasDocuments }: {
  enabled: boolean; onToggle: (enabled: boolean) => void; comparison: SkillComparison[];
  customTerms: string[]; onCustomTerms: (terms: string[]) => void;
  onAddEvidence: (title: string) => void; onLocate: (skillId: string) => void;
  requirements: JobRequirement[]; editing: boolean; hasDocuments: boolean;
}) {
  const [term, setTerm] = useState("");
  const [termError, setTermError] = useState("");
  const shared = comparison.filter(skill => skill.resumeHits.length);
  const absent = comparison.filter(skill => !skill.resumeHits.length);
  const unresolved = requirements.filter(row => row.match !== "Supported");
  function addTerm() {
    const next = term.trim();
    if (next.length < 2 || next.length > 60 || /[\r\n]/.test(next)) { setTermError("Enter one skill or phrase between 2 and 60 characters."); return; }
    if (customTerms.length >= 20) { setTermError("Remove a custom term before adding another (20 maximum)."); return; }
    if (!customSkillTerms([next]).length) { setTermError("That skill or a common variant is already in the vocabulary list."); return; }
    if (comparison.some(skill => skill.label.toLowerCase() === next.toLowerCase()) || customTerms.some(skill => skill.toLowerCase() === next.toLowerCase())) { setTermError("That term is already being compared."); return; }
    onCustomTerms([...customTerms, next]); setTerm(""); setTermError("");
  }
  return <section className={`skill-review${enabled ? " is-active" : ""}`} aria-label="Skill comparison">
    <div className="skill-review-toolbar"><div><h2>See the overlap.</h2><p>Compare skills and technical terms across your resume and this posting.</p></div>
      <label className="skill-toggle"><input type="checkbox" role="switch" checked={enabled} onChange={e => onToggle(e.target.checked)} aria-controls="skill-comparison-details"/><span className="skill-toggle-track" aria-hidden="true"/><span>Highlight matching skills</span></label>
    </div>
    {enabled && <div id="skill-comparison-details">
      <div className="skill-legend" aria-label="Highlight legend"><span><mark className="skill-highlight skill-shared">Shared wording</mark> In both documents</span><span><mark className="skill-highlight skill-posting-only">Posting only</mark> Not found in this resume</span></div>
      <p className="skill-review-help">This checks wording and common variants, not proficiency. An amber term may be a skill you have but haven’t included. Use the full requirement and your experience to judge the fit.</p>
      {!hasDocuments ? <p role="status">Add both the job description and resume to compare them.</p> : <>
      <p className="skill-counts" role="status"><strong>{shared.length} shared terms</strong><span>{absent.length} posting-only terms</span></p>
      {editing && <p className="skill-review-help">Highlights appear in the reading panes. Choose Read posting and Preview resume to see them; the comparison updates as you edit.</p>}
      <details className="skill-shared-list"><summary>Shared terms · {shared.length}</summary><div className="skill-term-chips">{shared.map(skill => <button type="button" key={skill.id} onClick={() => onLocate(skill.id)} title={`Find ${skill.label} in both reading panes`}>{skill.label}<span aria-hidden="true"> ↗</span></button>)}</div>{!shared.length && <p>No shared terms detected. Add a custom phrase below if the vocabulary list misses one.</p>}</details>
      <details className="skill-missing-list"><summary>Mentioned in the posting, not found in this resume · {absent.length}</summary>
        <p>Only add experience you can explain. This list includes required and preferred wording; it is not a list of disqualifications.</p>
        <div className="skill-missing-grid">{absent.map(skill => <div key={skill.id}><button type="button" className="skill-term-name" onClick={() => onLocate(skill.id)} title={`Find ${skill.label} in the posting`}>{skill.label} <span aria-hidden="true">↗</span></button><button type="button" className="button outline" onClick={() => onAddEvidence(skill.label)}>I have this experience</button></div>)}</div>
        {!absent.length && <p>All detected posting terms appear in your resume. Review the actual requirements for depth, scope and other gaps.</p>}
      </details>
      </>}
      <details className="skill-custom"><summary>Compare another skill or phrase</summary><p>Add a term the vocabulary list missed. Save changes to retain custom terms across devices for this application. Comparing a term does not add a qualification to your wiki or resume.</p><div className="skill-custom-form"><label htmlFor="skill-custom-term">Skill or phrase<input id="skill-custom-term" value={term} onChange={e => { setTerm(e.target.value); setTermError(""); }} maxLength={60} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addTerm(); } }} placeholder="For example: rack elevations"/></label><button type="button" className="button outline" onClick={addTerm} disabled={!term.trim() || customTerms.length >= 20}>Compare term</button></div>{termError && <p role="alert">{termError}</p>}<div className="skill-term-chips">{customTerms.map(label => <button type="button" key={label} onClick={() => onCustomTerms(customTerms.filter(x => x !== label))} aria-label={`Stop comparing ${label}`}>{label} <span aria-hidden="true">×</span></button>)}</div>{customTerms.filter(label => !comparison.some(skill => skill.id === `custom:${label.toLowerCase()}`)).map(label => <p key={label} className="skill-review-help">“{label}” wasn’t found in the posting.</p>)}</details>
      {unresolved.length > 0 && <details className="skill-requirement-review"><summary>Requirements that still need review · {unresolved.length}</summary><p>The saved evidence assessment considers more than shared words. These partial matches, gaps and unanswered logistics remain open for your review.</p><div className="skill-requirement-list">{unresolved.map(row => <article key={row.id}><span className={`match-label match-${row.match.toLowerCase()}`}>{row.match} · {row.importance}</span><h3>{row.text}</h3><p>{row.note}</p><button type="button" className="button outline" onClick={() => onAddEvidence(row.text)}>Add my experience or clarification</button></article>)}</div></details>}
    </div>}
  </section>;
}

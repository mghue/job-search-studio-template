"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ApplicationDraft, CareerEntry } from "../lib/career";
import type { SkillComparison } from "../lib/skill-overlap";
import { analyzeResume, contentDiagnostics, bulletChecks, evidenceForMissingSkills, replaceResumeBullet } from "../lib/resume-coach";

export function ResumeCoach({ draft, entries, comparison, onResume, onRequest, onEvidence }: {
  draft: ApplicationDraft; entries: CareerEntry[]; comparison: SkillComparison[];
  onResume: (text: string) => void; onRequest: (text: string) => void; onEvidence: (title: string) => void;
}) {
  const analysis = useMemo(() => analyzeResume(draft.resume), [draft.resume]);
  const diagnostics=useMemo(()=>contentDiagnostics(draft.resume),[draft.resume]);
  const workbench=useRef<HTMLDetailsElement>(null);
  const bulletInput=useRef<HTMLTextAreaElement>(null);
  const missing = useMemo(() => evidenceForMissingSkills(comparison, entries), [comparison, entries]);
  const [selected, setSelected] = useState<{index: number; line: string; text: string} | null>(null);
  const [replacement, setReplacement] = useState("");
  const [action, setAction] = useState("");
  const [scope, setScope] = useState("");
  const [outcome, setOutcome] = useState("");
  const [message, setMessage] = useState("");
  const [undo, setUndo] = useState<{before: string; after: string} | null>(null);
  const coverage = comparison.length && draft.resume.trim() && draft.jobDescription?.trim() ? Math.round(comparison.filter(t => t.resumeHits.length).length / comparison.length * 100) : null;
  function choose(value: string) {
    const bullet = analysis.bullets.find(b => b.index === Number(value)) ?? null;
    setSelected(bullet); setReplacement(bullet?.text || ""); setAction(""); setScope(""); setOutcome(""); setMessage("");
  }
  function apply() {
    if (!selected) return;
    try {
      const after = replaceResumeBullet(draft.resume, selected.index, selected.line, replacement);
      setUndo({before: draft.resume, after}); onResume(after); setSelected(null); setMessage("Bullet replaced. Review the resume, then save your changes.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not apply this edit."); }
  }
  const pending=Boolean(selected && replacement.trim()!==selected.text);
  useEffect(()=>{if(!pending)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[pending]);
  const fresh = selected && draft.resume.split("\n")[selected.index] === selected.line;
  return <section className="resume-coach" aria-label="Native resume coach">
    <div className="coach-heading"><div><span className="eyebrow">NATIVE RESUME COACH</span><h2>Make every claim count.</h2><p>Check the draft, recover relevant evidence, and sharpen one bullet at a time.</p></div><div className="coach-scores"><div><strong>{analysis.score === null ? "—" : `${analysis.score}%`}</strong><span>Text checklist</span></div><div><strong>{coverage === null ? "—" : `${coverage}%`}</strong><span>Detected term coverage</span></div></div></div>
    <p className="career-help">The checklist is the share of 12 text checks passed. Term coverage counts detected posting terms found in the resume, including your custom terms. Neither predicts ATS ranking, qualification or hiring outcomes. Formatting in your exported document still needs review.</p>
    <div className="coach-sections">
      <details><summary>Prioritized draft checks · {analysis.checks.filter(c => !c.passed).length} to review</summary><p>{analysis.words} words · {analysis.bullets.length} detected bullets. Checks update as you edit.</p>{analysis.checks.slice().sort((a,b) => Number(a.passed)-Number(b.passed)).map(check => <article key={check.label}><strong>{check.passed ? "Pass" : "Review"} · {check.label}</strong><p>{check.help}</p></article>)}</details>
      <details><summary>Experience you may be underselling · {missing.filter(row => row.entries.length).length} terms with career evidence</summary><p>These terms are missing from this resume. Wiki mentions are leads for your review, not proof of the employer’s required depth or proficiency.</p>{!draft.jobDescription?.trim() ? <p>Add the full posting to find relevant evidence.</p> : !missing.length ? <p>No missing detected terms. Check the full requirements and add custom terms in the overlap panel.</p> : missing.map(({term, entries: matches}) => <article key={term.id}><h3>{term.label}</h3>{matches.length ? <><p>Found in your career wiki:</p>{matches.slice(0,3).map(entry => <details key={entry.id}><summary>{entry.title} · {entry.status}</summary><p className="coach-evidence">{entry.body}</p><p className="career-help">Source: {entry.evidence}</p><button type="button" className="button outline" onClick={() => onRequest(`Review ${term.label} for ${draft.company}: ${draft.role}. Career evidence ID: ${entry.id}. Use only the documented scope in “${entry.title}”. Read the complete posting and revise an existing bullet or skills line where relevant; avoid adding redundant bullets or inventing proficiency.`)}>Prepare revision request</button></details>)}</> : <><p>No matching confirmed or resume-supported wiki entry. Record an example if you have this experience.</p><button type="button" className="button outline" onClick={() => onEvidence(term.label)}>Add my experience</button></>}</article>)}</details>
      <details><summary>Real-time content review · {diagnostics.length} bullets to refine</summary><p>Review weak openings, length, missing scope, repeated bullets and inconsistent punctuation. Qualitative results are valid; metrics are never invented.</p>{diagnostics.map(b=><article key={b.index}><strong>Resume line {b.index+1}</strong><p>{b.text}</p><ul>{b.issues.map(issue=><li key={issue}>{issue}</li>)}</ul><button type="button" className="button outline" onClick={()=>{if(pending && !window.confirm("Discard the current un-applied bullet edit?"))return;choose(String(b.index));if(workbench.current)workbench.current.open=true;requestAnimationFrame(()=>{workbench.current?.scrollIntoView({block:"start"});bulletInput.current?.focus({preventScroll:true});});}}>Edit this bullet</button></article>)}{!diagnostics.length && <p>No bullet issues detected. Review accuracy and relevance manually.</p>}</details>
      <details ref={workbench}><summary>Bullet workbench · edit with a before-and-after preview</summary><p>Select a bullet, edit it directly, or compose it from your own facts. Applying replaces only the selected line. No numbers or achievements are generated.</p><label>Choose a bullet<select value={selected?.index ?? ""} onChange={e => {if(pending && !window.confirm("Discard the current un-applied bullet edit?"))return;choose(e.target.value);}}><option value="" disabled>Select an accomplishment</option>{analysis.bullets.map(b => <option key={b.index} value={b.index}>{b.text.slice(0,130)}</option>)}</select></label>{!analysis.bullets.length && <p>Add hyphen or • bullets in Edit resume to use the workbench.</p>}{selected && <><div className="coach-before-after"><div><h3>Before</h3><p>{selected.text}</p></div><div><h3>After</h3><p>{replacement || "Your edited bullet will appear here."}</p></div></div><label>Revised bullet<textarea ref={bulletInput} rows={4} maxLength={1500} value={replacement} onChange={e => setReplacement(e.target.value)}/></label><ul className="coach-bullet-checks">{bulletChecks(replacement).map(check => <li key={check.label}>{check.passed ? "Pass" : "Review"} · {check.label}{!check.passed && <span> — {check.help}</span>}</li>)}</ul><details><summary>Compose from confirmed facts</summary><label>Action and what you did<input value={action} maxLength={700} onChange={e=>setAction(e.target.value)} placeholder="For example: Automated weekly AV scheduling"/></label><label>Confirmed scope (optional)<input value={scope} maxLength={350} onChange={e=>setScope(e.target.value)} placeholder="Use the actual team, venue or project scale"/></label><label>Confirmed result (optional)<input value={outcome} maxLength={350} onChange={e=>setOutcome(e.target.value)} placeholder="An outcome you can explain in an interview"/></label><button type="button" className="button outline" disabled={!action.trim()} onClick={()=>setReplacement([action.trim().replace(/[.;]+$/, ""),scope.trim().replace(/[.;]+$/, ""),outcome.trim().replace(/[.;]+$/, "")].filter(Boolean).join("; ")+".")}>Preview my wording</button></details><p className="career-help">Check that the revised wording preserves your actual role, dates, scope and outcomes before applying.</p><button type="button" className="button dark" disabled={!fresh || !replacement.trim() || replacement.trim()===selected.text} onClick={apply}>Apply reviewed bullet</button>{!fresh && <p>This line has changed. Select the bullet again to edit its current version.</p>}</>}{message && <p role="status">{message}</p>}{undo && <button type="button" className="button outline" disabled={draft.resume!==undo.after} onClick={()=>{onResume(undo.before);setUndo(null);setMessage("Bullet edit undone. Save to retain this version.");}}>Undo last bullet edit</button>}</details>
    </div>
  </section>;
}

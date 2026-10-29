"use client";
import { useEffect, useRef, useState } from "react";
import type { ApplicationDraft, CareerWorkspace } from "../lib/career";
import { proposalWarnings, type ClaudeResult } from "../lib/claude-resume";

type Connection={configured:boolean;models:{id:string;name:string}[];defaultModel:string;error?:string};
export function ClaudeResumeAssistant({draft,workspace,revision,dirty,onUpdate}:{draft:ApplicationDraft;workspace:CareerWorkspace;revision:number;dirty:boolean;onUpdate:(patch:Partial<ApplicationDraft>)=>void}) {
  const [connection,setConnection]=useState<Connection|null>(null);
  const [model,setModel]=useState("");
  const [mode,setMode]=useState<"review"|"rewrite">("review");
  const [instruction,setInstruction]=useState("");
  const [result,setResult]=useState<ClaudeResult|null>(null);
  const [candidate,setCandidate]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [accepted,setAccepted]=useState(false);
  const [undo,setUndo]=useState<{before:ApplicationDraft;after:string}|null>(null);
  const sequence=useRef(0);
  useEffect(()=>()=>{sequence.current+=1;},[]);
  async function connect(){setError("");setBusy(true);const seq=++sequence.current;try{const response=await fetch("/api/claude/resume",{cache:"no-store"});const data=await response.json() as Connection;if(seq!==sequence.current)return;setConnection(data);setModel(data.defaultModel || "");if(!response.ok || data.error)throw new Error(data.error || "Could not connect to Claude.");}catch(e){if(seq===sequence.current)setError(e instanceof Error?e.message:"Connection failed.");}finally{if(seq===sequence.current)setBusy(false);}}
  async function ask(){
    if(busy || dirty || !model)return;
    setBusy(true);setError("");setNotice("");setResult(null);setCandidate("");setAccepted(false);setUndo(null);const seq=++sequence.current;
    try{
      const response=await fetch("/api/claude/resume",{method:"POST",headers:{"Content-Type":"application/json","X-Stream-Response":"1"},body:JSON.stringify({draftId:draft.id,revision,mode,instruction,model})});
      const data=await response.json() as ClaudeResult & {error?:string};
      if(seq!==sequence.current)return;
      if(!response.ok || data.error)throw new Error(data.error || "Claude could not complete this request.");
      setResult(data);setCandidate(data.resume);
    }catch(e){if(seq===sequence.current)setError(e instanceof Error?e.message:"Request failed.");}
    finally{if(seq===sequence.current)setBusy(false);}
  }
  const stale=Boolean(result && (result.baseRevision!==revision || result.baseResume!==draft.resume || result.postingHash!==(draft.jobPosting?.hash || null)));
  let warnings:string[]=[];
  if(result?.resume && candidate){try{warnings=proposalWarnings({...result,resume:candidate},draft,workspace,"rewrite");}catch{warnings=["The referenced career evidence is no longer available. Reload and generate a new proposal."];}}
  function reviewRecord(){if(!result)return undefined;return {model:result.model,createdAt:new Date().toISOString(),analysis:result.analysis,remainingGaps:result.remainingGaps,evidenceIds:result.evidenceIds};}
  function apply(){if(!result || !candidate.trim() || stale || warnings.length || accepted)return;setUndo({before:draft,after:candidate});onUpdate({resume:candidate,claudeReview:reviewRecord(),resumeBasisHash:result.postingHash || undefined,status:"In review"});setAccepted(true);setNotice("Proposal added to the working draft. Review it, then use Save changes above to keep it.");}
  async function copy(){try{await navigator.clipboard.writeText([result?.analysis,...(result?.remainingGaps || [])].filter(Boolean).join("\n\n"));setNotice("Claude feedback copied.");}catch{setError("Clipboard unavailable. Select and copy the feedback below.");}}
  const ready=draft.jobDescriptionKind==="Full posting" && Boolean(draft.jobDescription?.trim());
  return <section className="claude-assistant" id="claude-assistant" aria-labelledby="claude-title">
    <div className="claude-heading"><div><span className="eyebrow">CLAUDE · CAREER WIKI ASSISTANT</span><h2 id="claude-title">A second perspective. Your evidence.</h2><p>Review or rewrite this resume using your saved career wiki, complete posting and open edit requests.</p></div><span className="claude-state">{connection?.configured && connection.models?.length ? "Connected" : "Setup required"}</span></div>
    <div className="claude-actions"><button type="button" className="button outline" disabled={busy} onClick={()=>void connect()}>{busy?"Working…":connection?"Check connection":"Connect Claude"}</button><a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener noreferrer">Claude API keys ↗</a></div>
    {(!connection?.configured || error) && <details className="claude-setup"><summary>Enable Claude securely</summary><p>In this Site’s settings, add <code>ANTHROPIC_API_KEY</code> as a secret environment variable, then publish to apply it. The key stays on the server. If your key requires a workspace, add <code>ANTHROPIC_WORKSPACE_ID</code> with the ID from Claude Console, or use a workspace-scoped key. You can also set <code>ANTHROPIC_RESUME_MODEL</code> to a preferred resume model ID.</p><p>Then choose Check connection. Available models are loaded from your Claude account. Each request uses your Claude API credits.</p><p>Claude Code is separate: use the project’s source handoff and <code>CLAUDE.md</code> to review bugs, design and features.</p></details>}
    {connection?.configured && connection.models?.length>0 && <>
      <div className="claude-controls"><label>Task<select value={mode} disabled={busy} onChange={e=>setMode(e.target.value as typeof mode)}><option value="review">Review wording, accuracy and job fit</option><option value="rewrite">Propose a revised resume</option></select></label><label>Claude model<select value={model} disabled={busy} onChange={e=>setModel(e.target.value)}>{connection.models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label></div>
      <label className="claude-instructions">Your instructions<textarea rows={3} maxLength={4000} value={instruction} disabled={busy} onChange={e=>setInstruction(e.target.value)} placeholder="For example: Shorten the summary, strengthen event production evidence, and keep every action statement past tense."/></label>
      <p className="claude-note">Sonnet is recommended for resume writing. Guidance adapted from <a href="https://github.com/yanliudesign/offer-toolkit-skill" target="_blank" rel="noopener noreferrer">Offer Toolkit</a> focuses on evidence, specific accomplishments and concise one-column content. Your past-tense preference and all credentials are preserved.</p>
      <p className="claude-privacy">Running a request sends your saved profile, usable career-wiki evidence, current resume, full posting and review requests to Anthropic. Excluded and unconfirmed entries are omitted. Newly confirmed answers are included only when you run a request.</p>
      {!ready && <p className="claude-note">Import or confirm the complete employer posting before using Claude.</p>}{dirty && <p className="claude-note">Save your current changes first so Claude uses the latest saved evidence and resume.</p>}
      <button type="button" className="button dark" disabled={busy || dirty || !ready || !model} onClick={()=>void ask()}>{busy?"Claude is reading the saved evidence…":mode==="review"?"Ask Claude to review":"Generate proposed resume"}</button>
    </>}
    {error && <p className="career-message error" role="alert">{error}</p>}{notice && <p className="career-message" role="status">{notice}</p>}
    {result && <div className="claude-result"><h3>Claude’s feedback</h3><p className="claude-feedback">{result.analysis}</p>{result.remainingGaps.length>0 && <><h3>Remaining gaps and questions</h3><ul>{result.remainingGaps.map((gap,i)=><li key={i}>{gap}</li>)}</ul></>}
      <details><summary>Career evidence referenced · {result.evidenceIds.length}</summary><ul>{result.evidenceIds.map(id=><li key={id}>{workspace.entries.find(e=>e.id===id)?.title || id}</li>)}</ul></details>
      <p className="claude-usage">{result.model} · {result.usage.inputTokens.toLocaleString()} input tokens · {result.usage.outputTokens.toLocaleString()} output tokens</p>
      <div className="claude-actions"><button type="button" className="button outline" onClick={()=>void copy()}>Copy feedback</button>{!result.resume && <button type="button" className="button outline" disabled={stale || accepted} onClick={()=>{onUpdate({claudeReview:reviewRecord()});setAccepted(true);setNotice("Feedback attached to the working application. Save changes above to retain it.");}}>Attach feedback to application</button>}</div>
      {result.resume && <><div className="claude-comparison"><div><h3>Resume Claude reviewed</h3><pre>{result.baseResume || "No saved resume yet."}</pre></div><div><h3>Proposed resume · {candidate.trim() ? candidate.trim().split(/\s+/).length : 0} words</h3><label className="sr-only" htmlFor={`claude-proposed-${draft.id}`}>Edit Claude’s proposed resume before applying</label><textarea id={`claude-proposed-${draft.id}`} rows={20} maxLength={20000} value={candidate} disabled={accepted} onChange={e=>setCandidate(e.target.value)}/></div></div>
      {!accepted && stale && <p className="claude-note" role="status">The resume, posting or workspace changed after this proposal. Save and generate a fresh proposal before applying it.</p>}
      {warnings.length>0 && !accepted && <div className="claude-note"><strong>Fix these items in the proposed text before applying:</strong><ul>{warnings.map(w=><li key={w}>{w}</li>)}</ul></div>}
      <p className="claude-privacy">Check every claim and metric before applying. Evidence references and formatting checks do not guarantee factual accuracy.</p>
      <div className="claude-actions"><button type="button" className="button dark" disabled={accepted || stale || Boolean(warnings.length) || !candidate.trim()} onClick={apply}>Use proposed resume</button>{undo && <button type="button" className="button outline" disabled={draft.resume!==undo.after} onClick={()=>{onUpdate({resume:undo.before.resume,claudeReview:undo.before.claudeReview,resumeBasisHash:undo.before.resumeBasisHash,resumeUpdatedAt:undo.before.resumeUpdatedAt,status:"In review"});setUndo(null);setAccepted(false);setNotice("Proposal undone in the working draft. Save changes if needed.");}}>Undo proposal</button>}</div></>}
    </div>}
    {draft.claudeReview && !result && <details className="claude-saved"><summary>Saved Claude feedback · {new Date(draft.claudeReview.createdAt).toLocaleDateString()}</summary><p className="claude-feedback">{draft.claudeReview.analysis}</p><ul>{draft.claudeReview.remainingGaps.map((gap,i)=><li key={i}>{gap}</li>)}</ul><small>{draft.claudeReview.model}</small></details>}
  </section>;
}

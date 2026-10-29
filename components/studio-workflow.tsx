"use client";
/* Native navigation is intentional: it preserves existing beforeunload guards for unsaved editors. */
/* eslint-disable @next/next/no-html-link-for-pages */
import {useState} from "react";
import {ArrowRight,Check,Clipboard,MessageCircle} from "lucide-react";
import type {ApplicationDraft} from "../lib/career";


export function WorkflowNav({active}:{active:"new"|"prepare"|"review"|"tracking"|"evidence"|"history"}) {
 const links=[{id:"new",label:"New jobs",href:"/"},{id:"prepare",label:"Prepare",href:"/prepare"},{id:"review",label:"Review",href:"/review"},{id:"tracking",label:"Tracking",href:"/applications"}];
 return <nav className="workflow-nav" aria-label="Job search workflow"><a className="workflow-brand" href="/">Job Search Studio<span>PRIVATE</span></a><div>{links.map((link,i)=><a key={link.id} href={link.href} aria-current={active===link.id?"page":undefined} className={active===link.id?"active":""}><small>0{i+1}</small>{link.label}</a>)}</div><details className="workflow-more"><summary>Evidence &amp; history</summary><div><a href="/career">Career wiki</a><a href="/skills">Skills &amp; gaps</a><a href="/?view=reports">Search history</a><a href="/maintenance">Archived reviews</a><a href="/?view=brief">Search brief</a></div></details></nav>;
}

export function DotRequest({title,description,request,compact=false}:{title:string;description:string;request:string;compact?:boolean}){
 const [copied,setCopied]=useState(false),[error,setError]=useState("");
 async function copy(){try{await navigator.clipboard.writeText(request);setCopied(true);setError("");}catch{setError("Select and copy the request below, then paste it into your conversation with dot.");}}
 return <section className={`dot-request${compact?" compact":""}`}><div className="dot-request-icon" aria-hidden="true"><MessageCircle size={21}/></div><div className="dot-request-copy"><span className="eyebrow">YOU TALK. DOT HELPS YOU MOVE.</span><h2>{title}</h2><p>{description}</p><small>This copies a request, not a message. Paste it into your existing chat with dot; nothing runs from this page.</small><details><summary>Read or select the request</summary><textarea aria-label="Request for dot" readOnly value={request} rows={5}/></details>{error && <p role="alert">{error}</p>}{copied && <p className="copy-confirmation" role="status">Copied. Paste into your chat with dot to continue.</p>}</div><button type="button" className="button dark" onClick={()=>void copy()}>{copied?<Check size={16}/>:<Clipboard size={16}/>} {copied?"Copy again":"Copy request"}<ArrowRight size={15}/></button></section>;
}

export function draftRequest(draft:ApplicationDraft,action:"prepare"|"review"="prepare"){
 return `dot, ${action==="review"?"independently review":"prepare or revise"} my application for ${draft.role || draft.name} at ${draft.company}. Workspace: ${draft.id}. Open ${typeof window!=="undefined"?window.location.origin:""}/review?draft=${encodeURIComponent(draft.id)}. Read the full saved employer posting, career wiki evidence, current manual edits and open revision requests. ${action==="review"?"Check factual support, fit, clarity and remaining gaps. Keep the review separate from drafting and do not label a generated draft as independently reviewed.":"Use only supported career evidence. Preserve my edits and previous versions. Flag missing facts instead of inventing them."} Explain proposed changes and save only within the access and permissions available in our chat. Leave the result for my review. Do not use paid API calls, recalculate fit, contact employers, or apply. If access is unavailable, tell me what is blocked.`;
}

export function ReviewStates({draft}:{draft:ApplicationDraft}){
 const accepted=(draft.changeDecisions || []).filter(item=>item.status==="Accepted").length;
 const rejected=(draft.changeDecisions || []).filter(item=>item.status==="Rejected").length;
 const submission=draft.submissionSnapshots?.at(-1);
 return <div className="review-states" aria-label="Application review evidence"><div><span>DRAFT</span><strong>{draft.resume.trim()?"Draft available":"Not prepared"}</strong></div><div><span>WORDING DECISIONS</span><strong>{accepted || rejected?`${accepted} kept · ${rejected} restored`:"Not separately recorded"}</strong></div><div><span>SUBMISSION RECORD</span><strong>{submission?`${submission.resumeHash.slice(0,10)}… · ${submission.submittedOn}`:draft.status==="Submitted"?"Legacy submission · no fingerprint":"Not recorded"}</strong></div></div>;
}

export function ReviewProvenance({draft}:{draft:ApplicationDraft}){
 if(!draft.claudeReview)return null;
 return <details className="review-provenance"><summary>Historical model review · {draft.claudeReview.model} · {new Date(draft.claudeReview.createdAt).toLocaleDateString()}</summary><p>This saved model output is provenance, not proof of independent review or your approval. It has not been rerun.</p><p style={{whiteSpace:"pre-wrap"}}>{draft.claudeReview.analysis}</p>{draft.claudeReview.remainingGaps.length>0 && <ul>{draft.claudeReview.remainingGaps.map((gap,i)=><li key={i}>{gap}</li>)}</ul>}<small>{draft.claudeReview.evidenceIds.length} linked evidence records retained.</small></details>;
}

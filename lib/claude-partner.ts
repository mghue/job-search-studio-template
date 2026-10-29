import { z } from "zod";
import type { ApplicationDraft, CareerWorkspace } from "./career";
import { proposalWarnings, type ClaudeProposal } from "./claude-resume";

export const targetCompanies = new Set(["anthropic", "openai"]);
export function canonicalSearchJobUrl(raw:string){
  const url=new URL(raw);url.hash="";
  // Ashby search can return the application form instead of the job detail page.
  if(url.hostname==="jobs.ashbyhq.com" && /^\/[^/]+\/[^/]+\/application\/?$/.test(url.pathname))url.pathname=url.pathname.replace(/\/application\/?$/,"");
  return url.href;
}
export function isPartnerTarget(draft:ApplicationDraft){return targetCompanies.has(draft.company.trim().toLowerCase()) && draft.status!=="Submitted";}
export function referenceResume(workspace:CareerWorkspace){
  // This owner-reviewed resume holds the corrected titles, dates and credentials.
  return workspace.drafts.find(d=>["Ready to apply","Submitted"].includes(d.status) && d.resume.trim())?.resume || "";
}
export function applyClaudeResume(workspace:CareerWorkspace,draftId:string,proposal:ClaudeProposal,model:string,now:string,approvedIds?:Set<string>){
  const draft=workspace.drafts.find(d=>d.id===draftId);
  if(!draft || draft.status==="Submitted" || !(approvedIds?approvedIds.has(draftId):isPartnerTarget(draft)))throw new Error("Choose an unsubmitted Anthropic or OpenAI application.");
  if(draft.jobDescriptionKind!=="Full posting" || !draft.jobDescription?.trim())throw new Error("A complete employer posting is required.");
  const reference=referenceResume(workspace);
  if(!reference)throw new Error("The reviewed resume reference is missing. Use the individual resume assistant.");
  const warnings=proposalWarnings(proposal,{...draft,resume:reference},workspace,"rewrite");
  if(warnings.length)throw new Error(warnings.join("\n"));
  return {...workspace,drafts:workspace.drafts.map(d=>d.id===draftId?{...d,resume:proposal.resume,status:"In review" as const,resumeUpdatedAt:now,resumeBasisHash:d.jobPosting?.hash,claudeReview:{model,createdAt:now,analysis:proposal.analysis,remainingGaps:proposal.remainingGaps,evidenceIds:proposal.evidenceIds}}:d)};
}
export const discoveredJobsSchema=z.object({summary:z.string().min(1).max(2000),jobs:z.array(z.object({url:z.string().url().max(2000),company:z.string().min(1).max(180),title:z.string().min(1).max(180),fit:z.string().min(1).max(2000),gaps:z.string().max(2000)}).strict()).max(6)}).strict();
export const searchReportTool={name:"report_jobs",description:"Report up to six relevant live employer job postings, with evidence-based fit and gaps. Use only URLs returned by web search.",input_schema:{type:"object",additionalProperties:false,required:["summary","jobs"],properties:{summary:{type:"string"},jobs:{type:"array",maxItems:6,items:{type:"object",additionalProperties:false,required:["url","company","title","fit","gaps"],properties:{url:{type:"string"},company:{type:"string"},title:{type:"string"},fit:{type:"string"},gaps:{type:"string"}}}}}}};
export function retrievedSearchUrls(content:unknown[]):Set<string>{
  const urls=new Set<string>();
  for(const raw of content){const b=raw as {type?:string;content?:unknown[]};if(b.type!=="web_search_tool_result" || !Array.isArray(b.content))continue;
    for(const item of b.content){const r=item as {type?:string;url?:string};if(r.type==="web_search_result" && typeof r.url==="string")try{const u=new URL(r.url);u.hash="";urls.add(u.href);}catch{}}
  }
  return urls;
}

import { claudeHeaders, claudeAuthorized, claudeConfiguration, claudeModels,claudeResumeOptions, claudeProviderError,claudeMessageFetch } from "../../../../lib/claude-api";
import { database } from "../../../../lib/job-data";
import { claudeContext, claudeEvidence, claudeProposalSchema, claudeRequestSchema, claudeSystem, proposalTool, proposalWarnings } from "../../../../lib/claude-resume";
import { loadCareerWorkspace } from "../../../../lib/career-storage";

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
export async function GET() { return json({configured:false,models:[],defaultModel:"",retired:true}); }
// Retained private implementation for historical validation regression tests; never exported as a route.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function handlePOST(request:Request) {
  if(!claudeAuthorized(request))return json({error:"Sign in to use the Claude assistant."},401);
  const origin=request.headers.get("Origin");
  if(origin && origin!==new URL(request.url).origin)return json({error:"Use the assistant from this site."},403);
  const {key}=claudeConfiguration();
  if(!key)return json({error:"Configure ANTHROPIC_API_KEY as a secret in Site settings and publish to enable Claude."},503);
  try {
    const raw=await request.text();
    if(new TextEncoder().encode(raw).byteLength>10000)return json({error:"Shorten your instructions before trying again."},413);
    let input:unknown;try{input=JSON.parse(raw);}catch{return json({error:"Send a valid assistant request."},400);}
    const parsed=claudeRequestSchema.safeParse(input);
    if(!parsed.success)return json({error:"Check the selected application, model and instructions."},400);
    const {draftId,revision,mode,instruction,model}=parsed.data;
    const loaded=await loadCareerWorkspace(database());
    if(!loaded.revision)return json({error:"Save your career wiki and application first."},404);
    if(loaded.revision!==revision)return json({error:"The saved workspace changed. Reload before asking Claude to use the latest evidence."},409);
    const workspace=loaded.workspace;
    const draft=workspace.drafts.find(d=>d.id===draftId);
    if(!draft)return json({error:"This saved application was not found."},404);
    if(draft.jobDescriptionKind!=="Full posting" || !draft.jobDescription?.trim())return json({error:"Import or confirm the full employer posting first."},400);
    if(!claudeEvidence(workspace).length)return json({error:"Add confirmed career evidence before generating a resume."},400);
    const context=claudeContext(workspace,draft);
    if(new TextEncoder().encode(context).byteLength>600000)return json({error:"The career context is too large. Shorten duplicate wiki entries before trying again."},413);
    const available=await claudeModels(key);
    if(!available.some(m=>m.id===model))return json({error:"Choose a Claude model available to your API key."},400);
    const response=await claudeMessageFetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:claudeHeaders(key),signal:AbortSignal.timeout(180000),body:JSON.stringify({model,...claudeResumeOptions(model),max_tokens:16000,system:claudeSystem,tools:[proposalTool],tool_choice:{type:"auto"},messages:[{role:"user",content:`Mode: ${mode}\nUser instructions: ${instruction || (mode==="review"?"Review accuracy, wording and alignment with the complete posting.":"Improve this resume using relevant career evidence and open requests.")}\n\nSOURCE DATA\n${context}`}]})});
    if(!response.ok) {
      return json({error:await claudeProviderError(response,key)},502);
    }
    const data=await response.json() as {stop_reason?:string;content?:{type:string;name?:string;input?:unknown}[];usage?:{input_tokens:number;output_tokens:number}};
    if(data.stop_reason==="max_tokens")return json({error:"Claude's response was cut short. Try a more focused request."},502);
    const tool=data.content?.find(block=>block.type==="tool_use" && block.name==="propose_resume");
    const result=claudeProposalSchema.safeParse(tool?.input);
    if(!result.success)return json({error:"Claude returned an incomplete proposal. Try again; the saved resume is unchanged."},502);
    const proposal={...result.data,resume:mode==="review"?"":result.data.resume};
    const warnings=proposalWarnings(proposal,draft,workspace,mode);
    // Read-only: accepting a proposal uses the existing revision-guarded save.
    return json({...proposal,baseRevision:loaded.revision,baseResume:draft.resume,postingHash:draft.jobPosting?.hash || null,model,warnings,usage:{inputTokens:data.usage?.input_tokens || 0,outputTokens:data.usage?.output_tokens || 0}});
  }catch(error){
    if(error instanceof Error && (error.name==="TimeoutError" || error.name==="AbortError"))return json({error:"Claude timed out. Try a focused request; your saved resume is unchanged."},504);
    return json({error:"Could not complete the Claude review. Your saved data is unchanged. Check the connection and try again."},502);
  }
}

// Retired paid workflow: stale tabs must not trigger API charges or changes.
export async function POST(){return json({error:"In-site model actions are retired. Continue in your existing chat with dot. No paid call or data change was made."},410);}

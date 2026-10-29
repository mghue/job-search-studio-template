import { env } from "cloudflare:workers";
export const claudeHeaders=(key:string)=>({"x-api-key":key,"anthropic-version":"2023-06-01","Content-Type":"application/json",...(env.ANTHROPIC_WORKSPACE_ID?.trim()?{"anthropic-workspace-id":env.ANTHROPIC_WORKSPACE_ID.trim()}:{})});
export function claudeAuthorized(request:Request){return Boolean(request.headers.get("oai-authenticated-user-id"));}
export function claudeConfiguration(){return {key:env.ANTHROPIC_API_KEY?.trim() || "",model:env.ANTHROPIC_MODEL?.trim() || ""};}
// Resume writing has its own cost-conscious default; maintenance keeps Opus.
// Never select a model that the account's live Models API did not return.
export function claudeResumeModel(available:{id:string;name:string}[]){
 const preferred=env.ANTHROPIC_RESUME_MODEL?.trim();
 return available.find(m=>m.id===preferred)?.id
  || available.find(m=>m.id==='claude-sonnet-5-5')?.id
  || available.find(m=>/sonnet/i.test(m.name))?.id
  || available.find(m=>m.id===claudeConfiguration().model)?.id
  || available[0]?.id || '';
}
export function claudeResumeOptions(model:string){
 // Sonnet 5.5 defaults to high effort; medium fits this bounded editing task.
 // Older selectable models receive no unsupported effort parameter.
 return model==='claude-sonnet-5-5'?{output_config:{effort:'medium'}}:{};
}
export async function claudeProviderError(response:Response,key:string){
  // Only display the provider's structured error message, with credentials redacted.
  const data=await response.json().catch(()=>null) as {message?:string;error?:{type?:string;message?:string} | string} | null;
  const raw=typeof data?.error==='string'?data.error:typeof data?.error?.message==='string'?data.error.message:typeof data?.message==='string'?data.message:"";
  const message=raw.replaceAll(key,"[redacted]").replace(/sk-[a-zA-Z0-9_-]+/g,"[redacted]").replace(/[\r\n\t]+/g," ").slice(0,240);
  if(/not scoped to a workspace|anthropic-workspace-id/i.test(message))return "This Claude key needs a workspace ID. Add ANTHROPIC_WORKSPACE_ID in Site settings and publish, or replace the secret with a workspace-scoped API key.";
  if(/credit balance|insufficient.*credit|billing/i.test(message))return "Claude API billing needs attention. Add API credits in the Claude Console; a Claude subscription does not fund API usage.";
  if(response.status===401 || response.status===403)return "Claude rejected the configured API key or account access. Check the secret and account permissions in the Claude Console.";
  if(response.status===429)return "Claude's usage or rate limit was reached. Check your API balance and try later.";
  if(response.status===529 || response.status===503)return "Claude is temporarily unavailable. Try again later.";
  return `Claude returned HTTP ${response.status}.${message?` ${message}`:" Check the API account and try again."} Your saved resume is unchanged.`;
}
export async function claudeModels(key:string) {
  const response=await fetch("https://api.anthropic.com/v1/models?limit=100",{headers:claudeHeaders(key),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error(await claudeProviderError(response,key));
  const data=await response.json() as {data?:{id:string;display_name:string;lifecycle?:string}[]};
  return (data.data || []).filter(m=>/^claude-[a-zA-Z0-9._-]+$/.test(m.id) && !["retired","deprecated"].includes(m.lifecycle || "")).map(m=>({id:m.id,name:m.display_name}));
}

/** Accumulate Anthropic SSE internally; only validated final proposals reach the UI. */
export async function claudeMessageFetch(url:string,options:RequestInit){
 const payload=JSON.parse(String(options.body));
 const response=await fetch(url,{...options,body:JSON.stringify({...payload,stream:true})});
 if(!response.ok || !response.headers.get('Content-Type')?.includes('text/event-stream'))return response;
 if(!response.body)throw new Error('Empty Claude stream.');
 const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',complete=false,total=0;
 const content:(Record<string,unknown> & {text?:string;thinking?:string;signature?:string})[]=[];const inputs=new Map<number,string>();let stop_reason:string|undefined,usage:Record<string,number>={};
 function event(line:string){
  if(!line.startsWith('data:'))return;
  const e=JSON.parse(line.slice(5).trim());
  if(e.type==='error')throw new Error('Claude streaming request failed.');
  if(e.type==='message_start'){
   if(e.message?.model && e.message.model!==payload.model)throw new Error('Claude returned a different model.');
   usage={...e.message?.usage};
  }
  else if(e.type==='content_block_start')content[e.index]={...e.content_block};
  else if(e.type==='content_block_delta'){
   if(e.delta?.type==='input_json_delta')inputs.set(e.index,(inputs.get(e.index) || '')+e.delta.partial_json);
   else if(e.delta?.type==='text_delta' && content[e.index])content[e.index].text=(content[e.index].text || '')+e.delta.text;
   else if(e.delta?.type==='thinking_delta' && content[e.index])content[e.index].thinking=(content[e.index].thinking || '')+e.delta.thinking;
   else if(e.delta?.type==='signature_delta' && content[e.index])content[e.index].signature=(content[e.index].signature || '')+e.delta.signature;
  }else if(e.type==='content_block_stop' && inputs.has(e.index))content[e.index].input=JSON.parse(inputs.get(e.index) || '{}');
  else if(e.type==='message_delta'){stop_reason=e.delta?.stop_reason;usage={...usage,...e.usage};}
  else if(e.type==='message_stop')complete=true;
 }
 try{while(!complete){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>5000000)throw new Error('Claude stream exceeded its limit.');pending+=decoder.decode(value,{stream:true});let end;while((end=pending.indexOf('\n'))>=0){event(pending.slice(0,end).replace(/\r$/,''));pending=pending.slice(end+1);}}
  if(!complete)throw new Error('Claude stream was interrupted.');
  return Response.json({content,stop_reason,usage});
 }finally{await reader.cancel().catch(()=>{});}
}

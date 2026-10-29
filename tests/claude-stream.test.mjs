import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const compile=s=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const env=compile('export const env={};');
const code=readFileSync(new URL('../lib/claude-api.ts',import.meta.url),'utf8').replace('"cloudflare:workers"',JSON.stringify(env));
const {claudeMessageFetch}=await import(compile(code));
test('Claude SSE reconstructs UTF-8 tool JSON across transport chunks and refuses incomplete or alternate-model responses',async()=>{
 const native=globalThis.fetch;let requested;
 const events=[{type:'message_start',message:{model:'claude-opus-5-5',usage:{input_tokens:100}}},{type:'content_block_start',index:0,content_block:{type:'tool_use',name:'organize_wiki',input:{}}},{type:'content_block_delta',index:0,delta:{type:'input_json_delta',partial_json:'{"summary":"Réview","changes":'}},{type:'content_block_delta',index:0,delta:{type:'input_json_delta',partial_json:'[]}'}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'tool_use'},usage:{output_tokens:40}},{type:'message_stop'}];
 const stream=list=>{const bytes=new TextEncoder().encode(list.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.slice(i,i+7));c.close();}}),{headers:{'Content-Type':'text/event-stream'}});};
 globalThis.fetch=async(u,o)=>{requested=JSON.parse(o.body);return stream(events);};
 try{const options={method:'POST',body:JSON.stringify({model:'claude-opus-5-5'})};const result=await (await claudeMessageFetch('https://api.anthropic.com/v1/messages',options)).json();assert.equal(requested.stream,true);assert.deepEqual(result.content[0].input,{summary:'Réview',changes:[]});assert.deepEqual(result.usage,{input_tokens:100,output_tokens:40});assert.equal(result.stop_reason,'tool_use');
  globalThis.fetch=async()=>stream(events.slice(0,-1));await assert.rejects(()=>claudeMessageFetch('https://api.anthropic.com/v1/messages',options),/interrupted/);
  globalThis.fetch=async()=>stream([{type:'message_start',message:{model:'claude-sonnet-5-5'}}]);await assert.rejects(()=>claudeMessageFetch('https://api.anthropic.com/v1/messages',options),/different model/);
 }finally{globalThis.fetch=native;}
});
test('long response keepalive returns errors as explicit status and never applies partial results',async()=>{
 const {streamJson}=await import(compile(readFileSync(new URL('../lib/response-stream.ts',import.meta.url),'utf8')));
 const response=streamJson(()=>Promise.resolve(Response.json({error:'Stale revision'},{status:409})));
 assert.equal(response.headers.get('Cache-Control'),'no-store, no-transform');assert.deepEqual(await response.json(),{error:'Stale revision',status:409});
});

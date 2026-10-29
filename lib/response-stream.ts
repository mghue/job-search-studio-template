/** Keep long model requests responsive across hosting proxies without exposing tokens. */
export function streamJson(run:()=>Promise<Response>):Response{
 const encoder=new TextEncoder();let timer:ReturnType<typeof setInterval>|undefined;let closed=false;
 const body=new ReadableStream<Uint8Array>({
  start(controller){
   const send=(text:string)=>{if(!closed)try{controller.enqueue(encoder.encode(text));}catch{closed=true;}};
   send(' \n');timer=setInterval(()=>send(' \n'),5000);
   void (async()=>{try{const response=await run();const data=await response.json() as Record<string,unknown>;send(JSON.stringify({...data,...(!response.ok?{status:response.status}:{})}));}catch{send(JSON.stringify({error:'The request could not finish. Refresh to check saved work before retrying.',status:502}));}finally{clearInterval(timer);if(!closed){closed=true;controller.close();}}})();
  },cancel(){closed=true;clearInterval(timer);}
 });
 return new Response(body,{headers:{'Content-Type':'application/json','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'}});
}

import {z} from 'zod';
import {database,type Lead} from '../../../../lib/job-data';
import {workspaceSchema} from '../../../../lib/career';
import {patchApplication} from '../../../../lib/career-workflow';
import {importJobPosting,PostingImportError} from '../../../../lib/job-posting';
import {claudeAuthorized} from '../../../../lib/claude-api';
import {rankedPayLeads,activeResumeLeads,annualPayFloor} from '../../../../lib/posted-pay';
import {loadCareerWorkspace,saveCareerWorkspace} from '../../../../lib/career-storage';
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const input=z.object({scope:z.enum(['top-paying','all-leads']).default('top-paying'),leadId:z.string().min(1).max(500),revision:z.number().int().nonnegative()}).strict();
export async function GET(request:Request){
 if(!claudeAuthorized(request))return json({error:'Sign in to prepare leads.'},401);
 try{const db=database(),loaded=await loadCareerWorkspace(db);if(!loaded.revision)return json({revision:0,leads:[]});const w=loaded.workspace;const leads=await db.prepare('SELECT * FROM leads').all<Lead>();return json({revision:loaded.revision,leads:(new URL(request.url).searchParams.get('scope')==='all-leads'?activeResumeLeads(leads.results,w):rankedPayLeads(leads.results,w)).map(l=>({id:l.id,company:l.company,title:l.title,url:l.url,payRange:l.pay_range,payFloor:annualPayFloor(l.pay_range),verified:w.drafts.some(d=>d.leadId===l.id && d.jobDescriptionKind==='Full posting' && d.jobPosting?.retrievedAt.slice(0,10)===new Date().toISOString().slice(0,10))}))});}catch{return json({error:'Could not load paying leads.'},500);}
}
export async function POST(request:Request){
 if(!claudeAuthorized(request))return json({error:'Sign in to prepare leads.'},401);
 if(request.headers.get('Origin') && request.headers.get('Origin')!==new URL(request.url).origin)return json({error:'Prepare leads from this site.'},403);
 try{const raw=await request.text();if(raw.length>2000)return json({error:'Invalid lead request.'},413);const parsed=input.safeParse(JSON.parse(raw));if(!parsed.success)return json({error:'Choose a lead and current revision.'},400);
  const db=database(),loaded=await loadCareerWorkspace(db);if(!loaded.revision || loaded.revision!==parsed.data.revision)return json({error:'The wiki changed. Refresh before preparing leads.'},409);
  const w=loaded.workspace,leads=await db.prepare('SELECT * FROM leads').all<Lead>();const lead=(parsed.data.scope==='all-leads'?activeResumeLeads(leads.results,w):rankedPayLeads(leads.results,w)).find(l=>l.id===parsed.data.leadId);if(!lead)return json({error:'This lead is not an eligible active opening.'},400);
  const imported=await importJobPosting(lead.url),p=imported.posting;
  const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();if(normalize(p.title)!==normalize(lead.title))return json({error:`The source now shows “${p.title}”. Review this lead before drafting.`},422);
  if(parsed.data.scope==='top-paying' && annualPayFloor(p.payRange)===null)return json({error:'The current full posting does not provide comparable USD pay. No draft was created.'},422);
  const now=new Date().toISOString(),existing=w.drafts.find(d=>d.leadId===lead.id && d.status!=='Submitted');
  const d=existing?patchApplication(existing,{jobDescription:imported.text,jobDescriptionKind:'Full posting',jobPosting:p,checkedOn:now.slice(0,10)}):{id:crypto.randomUUID(),name:`${lead.company} · ${lead.title}`,company:lead.company,role:lead.title,leadId:lead.id,url:lead.url,status:'In review' as const,resume:'',letter:'',notes:'Prepared for the explicit Claude resume run. Confirm remaining qualifications before applying.',jobDescription:imported.text,jobDescriptionKind:'Full posting' as const,jobPosting:p,checkedOn:now.slice(0,10),requirements:[],editRequests:[]};
  const next=workspaceSchema.parse({...w,drafts:existing?w.drafts.map(x=>x.id===d.id?d:x):[...w.drafts,d]});
  const saved=await saveCareerWorkspace(db,next,loaded.revision,now);if(!saved)return json({error:'Another edit was saved during import. Refresh.'},409);
  await db.prepare('UPDATE leads SET pay_range = ?, updated_at = ? WHERE id = ?').bind(p.payRange.slice(0,180),now,lead.id).run();
  return json({revision:saved.revision,draftId:d.id,company:lead.company,role:lead.title,payRange:p.payRange});
 }catch(error){return json({error:error instanceof PostingImportError?error.message:'Could not verify the complete employer posting. No partial posting was saved.'},error instanceof PostingImportError?error.statusCode:502);}
}

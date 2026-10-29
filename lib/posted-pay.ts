import type {Lead} from './job-data';
import type {CareerWorkspace} from './career';
/** Comparable USD floor; explicit hourly/monthly rates are annualized. */
export function annualPayFloor(text:string):number|null{
 if(/\b(CAD|AUD|NZD|SGD|HKD|EUR|GBP)\b|[€£]/i.test(text))return null;
 const values=[...text.matchAll(/\$\s*([\d,]+(?:\.\d+)?)(?:\s*([km])(?![a-z]))?/gi),...text.matchAll(/([\d,]+(?:\.\d+)?)(?:\s*([km])(?![a-z]))?\s+USD\b/gi)].map(m=>Number(m[1].replaceAll(',',''))*(m[2]?.toLowerCase()==='k'?1000:m[2]?.toLowerCase()==='m'?1000000:1)).filter(n=>n>0 && Number.isFinite(n));
 if(!values.length)return null;let floor=Math.min(...values);
 if(/(?:\/|per\s+)(?:hr|hour)|\bhourly\b/i.test(text))floor*=2080;
 else if(/(?:\/|per\s+)month|\bmonthly\b/i.test(text))floor*=12;
 else if(/(?:\/|per\s+)week|\bweekly\b/i.test(text))floor*=52;
 // Avoid treating a bonus or unexplained small amount as annual base salary.
 return floor>=10000 && floor<=2000000?floor:null;
}
export function rankedPayLeads(leads:Lead[],w:CareerWorkspace){
 const submitted=new Set(w.drafts.filter(d=>d.status==='Submitted').map(d=>d.leadId));
 return leads.filter(l=>!['closed','applied','rejected','withdrawn'].includes(l.stage.toLowerCase()) && !submitted.has(l.id) && annualPayFloor(l.pay_range)!==null).sort((a,b)=>annualPayFloor(b.pay_range)!-annualPayFloor(a.pay_range)! || a.company.localeCompare(b.company) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
export function topVerifiedDrafts(leads:Lead[],w:CareerWorkspace,today=new Date().toISOString().slice(0,10)){
 return rankedPayLeads(leads,w).flatMap(l=>{const d=w.drafts.find(d=>d.leadId===l.id && d.status!=='Submitted' && d.jobDescriptionKind==='Full posting' && d.jobPosting?.retrievedAt.slice(0,10)===today);return d?[{...d,payRange:l.pay_range,payFloor:annualPayFloor(l.pay_range)}]:[];}).slice(0,15);
}
/** Explicit all-lead runs include undisclosed pay, but never submitted/closed jobs. */
export function activeResumeLeads(leads:Lead[],w:CareerWorkspace){
 const submitted=new Set(w.drafts.filter(d=>d.status==='Submitted').map(d=>d.leadId));
 return leads.filter(l=>!['closed','applied','rejected','withdrawn'].includes(l.stage.toLowerCase()) && !submitted.has(l.id)).sort((a,b)=>(annualPayFloor(b.pay_range)||0)-(annualPayFloor(a.pay_range)||0) || a.company.localeCompare(b.company) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
export function allVerifiedDrafts(leads:Lead[],w:CareerWorkspace,today=new Date().toISOString().slice(0,10)){
 return activeResumeLeads(leads,w).flatMap(l=>{const d=w.drafts.find(d=>d.leadId===l.id && d.status!=='Submitted' && d.jobDescriptionKind==='Full posting' && Boolean(d.jobDescription?.trim()) && d.jobPosting?.retrievedAt.slice(0,10)===today);return d?[{...d,payRange:l.pay_range}]:[];});
}

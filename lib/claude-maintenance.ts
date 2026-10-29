import {z} from 'zod';
import {categories,skillGroups,type CareerWorkspace} from './career';
export const organizationSchema=z.object({summary:z.string().min(1).max(8000),changes:z.array(z.object({id:z.string().max(500),title:z.string().min(1).max(220),category:z.enum(categories),skillGroup:z.enum(skillGroups).optional(),tags:z.array(z.string().max(100)).max(30),relatedEntryIds:z.array(z.string().max(500)).max(20)}).strict()).max(300)}).strict();
export const auditSchema=z.object({summary:z.string().min(1).max(8000),findings:z.array(z.object({path:z.string().max(300),severity:z.enum(['high','medium','low']),description:z.string().max(4000)}).strict()).max(40),patches:z.array(z.object({path:z.string().max(300),oldText:z.string().min(1).max(30000),newText:z.string().max(40000),reason:z.string().max(2000)}).strict()).max(20)}).strict();
export function organizeWiki(w:CareerWorkspace,proposal:z.infer<typeof organizationSchema>){
 const changes=new Map(proposal.changes.map(c=>[c.id,c]));
 if(changes.size!==proposal.changes.length || proposal.changes.some(c=>!w.entries.some(e=>e.id===c.id)))throw new Error('Unknown or duplicate career evidence ID.');
 const evidenceCategories=new Set(['Profile','Experience','Client portfolio','Project portfolio','Venue portfolio','Skills','Achievements']);
 return {...w,entries:w.entries.map(e=>{const c=changes.get(e.id);if(!c)return e;
  if(evidenceCategories.has(e.category)!==evidenceCategories.has(c.category))throw new Error('Organization cannot change whether an entry is usable resume evidence.');
  if(c.relatedEntryIds.some(id=>id===e.id || !w.entries.some(other=>other.id===id)))throw new Error('Invalid related evidence link.');
  return {...e,title:c.title,category:c.category,skillGroup:c.skillGroup,tags:[...new Set(c.tags)],relatedEntryIds:[...new Set(c.relatedEntryIds)]};
 })};
}

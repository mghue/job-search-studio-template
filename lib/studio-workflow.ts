import type {ApplicationDraft,CareerWorkspace} from "./career";
import type {Lead} from "./job-data";
const finishedStages=new Set(["applied","interview","offer","closed","rejected","withdrawn","submitted"]);
export function isPreparationLead(lead:Pick<Lead,"stage">){return !finishedStages.has(lead.stage.trim().toLowerCase());}
export function preparationDrafts(workspace:CareerWorkspace,leads:Lead[]|null):ApplicationDraft[]{
 return workspace.drafts.filter(d=>d.status!=="Submitted" && (!d.leadId || Boolean(leads?.some(l=>l.id===d.leadId&&isPreparationLead(l)))));
}
export type StudioView="leads"|"brief"|"reports";
export function studioViewFromUrl(url:string):StudioView {const view=new URL(url).searchParams.get("view");return view==="brief"||view==="reports"?view:"leads";}
export function studioViewUrl(url:string,view:StudioView):string {const target=new URL(url);if(view==="leads")target.searchParams.delete("view");else target.searchParams.set("view",view);return target.pathname+target.search+target.hash;}

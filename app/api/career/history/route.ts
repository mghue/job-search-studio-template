import { database, failure } from "../../../../lib/job-data";
import type { CareerWorkspace } from "../../../../lib/career";

export async function GET(request: Request) {
  try {
    const query=new URL(request.url).searchParams;
    const draftId=query.get("draft");
    const revision=query.get("revision");
    if (!draftId || draftId.length>500) return Response.json({error:"Choose an application to view its history."},{status:400});
    if (revision!==null) {
      if(!/^\d+$/.test(revision) || !Number.isSafeInteger(Number(revision))) return Response.json({error:"Invalid revision."},{status:400});
      const row=await database().prepare("SELECT revision, data, updated_at FROM career_revisions WHERE revision = ?").bind(Number(revision)).first<{revision:number;data:string;updated_at:string}>();
      const workspace=row ? JSON.parse(row.data) as CareerWorkspace : undefined;
      const draft=workspace?.drafts.find(d=>d.id===draftId);
      if(!row || !draft) return Response.json({error:"This application was not found in that revision."},{status:404});
      if(workspace?.documentStorage==="split-v1"){
        const version=await database().prepare("SELECT revision, name, resume, letter, updated_at FROM application_document_versions WHERE draft_id = ? AND revision <= ? ORDER BY revision DESC LIMIT 1").bind(draftId,Number(revision)).first<{revision:number;name:string;resume:string;letter:string;updated_at:string}>();
        if(version)return Response.json({revision:row.revision,updated_at:row.updated_at,resume:version.resume,letter:version.letter,name:draft.name},{headers:{"Cache-Control":"no-store"}});
      }
      return Response.json({revision:row.revision,updated_at:row.updated_at,resume:draft.resume,letter:draft.letter,name:draft.name},{headers:{"Cache-Control":"no-store"}});
    }
    const result=await database().prepare("SELECT revision, updated_at FROM career_revisions WHERE EXISTS (SELECT 1 FROM json_each(json_extract(data, '$.drafts')) WHERE json_extract(value, '$.id') = ?) ORDER BY revision DESC LIMIT 30").bind(draftId).all<{revision:number;updated_at:string}>();
    return Response.json({versions:result.results},{headers:{"Cache-Control":"no-store"}});
  } catch(error) {return failure(error);}
}

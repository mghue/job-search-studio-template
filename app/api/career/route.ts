import { database, failure } from "../../../lib/job-data";
import { applicationDraftSchema, workspaceSchema } from "../../../lib/career";
import { loadApplicationDraftAtRevision, loadCareerWorkspace, saveCareerWorkspace } from "../../../lib/career-storage";

export async function GET() {
  try {
    const loaded = await loadCareerWorkspace(database());
    return Response.json({ workspace: loaded.workspace, revision: loaded.revision, updated_at: loaded.updatedAt }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}

export async function PUT(request: Request) {
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 8_000_000) return Response.json({ error: "This workspace is too large to save." }, { status: 413 });
    let input;
    try { input = JSON.parse(raw); } catch { return Response.json({ error: "Invalid workspace data." }, { status: 400 }); }
    if (!input || typeof input !== "object" || Array.isArray(input)) return Response.json({error:"Invalid workspace data."},{status:400});
    const parsed = workspaceSchema.safeParse(input.workspace);
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Check the workspace fields before saving." }, { status: 400 });
    if (!Number.isInteger(input.revision) || input.revision < 0) return Response.json({ error: "Reload the current workspace revision before saving." }, { status: 400 });
    const saved = await saveCareerWorkspace(database(), parsed.data, input.revision);
    if (!saved) return Response.json({ error: "A newer version was saved elsewhere. Download your backup, then reload before merging your edits." }, { status: 409 });
    return Response.json({ revision: saved.revision, updated_at: saved.updatedAt, workspace: saved.workspace });
  } catch (error) { return failure(error); }
}

export async function PATCH(request: Request) {
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 500_000) return Response.json({ error: "This application is too large to save." }, { status: 413 });
    let input;
    try { input = JSON.parse(raw); } catch { return Response.json({ error: "Invalid application data." }, { status: 400 }); }
    if (!input || typeof input !== "object" || Array.isArray(input)) return Response.json({ error: "Invalid application data." }, { status: 400 });
    const parsed = applicationDraftSchema.safeParse(input.draft);
    if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message || "Check the application fields before saving." }, { status: 400 });
    if (!Number.isInteger(input.revision) || input.revision < 0) return Response.json({ error: "Reload the current workspace revision before saving." }, { status: 400 });
    const db = database();
    const loaded = await loadCareerWorkspace(db);
    const index = loaded.workspace.drafts.findIndex(draft => draft.id === parsed.data.id);
    if (index < 0) return Response.json({ error: "This application no longer exists. Reload before saving." }, { status: 404 });
    if (loaded.revision !== input.revision) {
      const baseDraft = await loadApplicationDraftAtRevision(db, parsed.data.id, input.revision);
      if (!baseDraft || JSON.stringify(baseDraft) !== JSON.stringify(loaded.workspace.drafts[index])) return Response.json({ error: "This application changed elsewhere. Download your backup, then reload before merging your edits." }, { status: 409 });
    }
    const drafts = [...loaded.workspace.drafts];
    drafts[index] = parsed.data;
    const saved = await saveCareerWorkspace(db, { ...loaded.workspace, drafts }, loaded.revision);
    if (!saved) return Response.json({ error: "A newer version was saved elsewhere. Download your backup, then reload before merging your edits." }, { status: 409 });
    return Response.json({ revision: saved.revision, updated_at: saved.updatedAt, workspace: saved.workspace, draft: saved.workspace.drafts.find(draft => draft.id === parsed.data.id) });
  } catch (error) { return failure(error); }
}

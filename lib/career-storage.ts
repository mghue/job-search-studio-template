import { emptyWorkspace, workspaceSchema, type ApplicationDraft, type CareerWorkspace } from "./career";

const MAX_REVISION_BYTES = 1_850_000;

type RevisionRow = { revision: number; data: string; updated_at: string };
type DocumentRow = {
  draft_id: string;
  revision: number;
  job_description: string;
  resume: string;
  letter: string;
  updated_at: string;
};

export type LoadedCareerWorkspace = {
  workspace: CareerWorkspace;
  revision: number;
  updatedAt: string | null;
};

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function pacificDate(iso: string) {
  const parts = new Intl.DateTimeFormat("en-US", {timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(iso));
  const value = Object.fromEntries(parts.map(part => [part.type,part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

async function captureSubmissionTransitions(workspace: CareerWorkspace, previous: CareerWorkspace, revision: number, now: string) {
  const previousById = new Map(previous.drafts.map(draft => [draft.id, draft]));
  const drafts = await Promise.all(workspace.drafts.map(async draft => {
    const prior = previousById.get(draft.id);
    // Submission fingerprints are server-owned. Ignore any client-supplied
    // array and carry forward only records already saved by this function.
    const clean = {...draft};
    delete clean.submissionSnapshots;
    const snapshots = prior?.submissionSnapshots || [];
    if (draft.status !== "Submitted" || prior?.status === "Submitted") return snapshots.length ? {...clean,submissionSnapshots:snapshots} : clean;
    if (snapshots.length >= 100) throw new Error("This application has reached its submission-record limit. Existing records were preserved; archive this workspace before recording another submission.");
    const resumeHash = await sha256(draft.resume);
    return {
      ...clean,
      submissionSnapshots: [...snapshots, {
        id: `submission-${revision}-${resumeHash.slice(0, 16)}`,
        capturedAt: now,
        workspaceRevision: revision,
        fingerprintVersion: "sha256-utf8-v1" as const,
        resumeHash,
        resumeWordCount: draft.resume.trim() ? draft.resume.trim().split(/\s+/).length : 0,
        ...(draft.jobPosting?.hash ? { postingHash: draft.jobPosting.hash } : {}),
        ...(draft.resumeBasisHash ? { resumeBasisHash: draft.resumeBasisHash } : {}),
        ...(draft.resumeUpdatedAt ? { resumeUpdatedAt: draft.resumeUpdatedAt } : {}),
        submittedOn: draft.applicationPlan?.submittedOn || pacificDate(now),
      }],
    };
  }));
  return { ...workspace, drafts };
}

function documents(draft: ApplicationDraft) {
  return {
    jobDescription: draft.jobDescription || "",
    resume: draft.resume,
    letter: draft.letter,
  };
}

function sameDocuments(left: ApplicationDraft, right: ApplicationDraft) {
  const a = documents(left), b = documents(right);
  return a.jobDescription === b.jobDescription && a.resume === b.resume && a.letter === b.letter;
}

export function splitApplicationDocuments(workspace: CareerWorkspace): CareerWorkspace {
  return {
    ...workspace,
    documentStorage: "split-v1",
    drafts: workspace.drafts.map(draft => {
      const slim = { ...draft, resume: "", letter: "" };
      delete slim.jobDescription;
      return slim;
    }),
  };
}

export function hydrateApplicationDocuments(workspace: CareerWorkspace, rows: DocumentRow[]): CareerWorkspace {
  if (workspace.documentStorage !== "split-v1") return workspace;
  const byId = new Map(rows.map(row => [row.draft_id, row]));
  return {
    ...workspace,
    drafts: workspace.drafts.map(draft => {
      const row = byId.get(draft.id);
      if (!row) return draft;
      return {
        ...draft,
        jobDescription: row.job_description || undefined,
        resume: row.resume,
        letter: row.letter,
      };
    }),
  };
}

export async function loadCareerWorkspace(db: D1Database): Promise<LoadedCareerWorkspace> {
  const row = await db.prepare("SELECT revision, data, updated_at FROM career_revisions ORDER BY revision DESC LIMIT 1").first<RevisionRow>();
  if (!row) return { workspace: emptyWorkspace, revision: 0, updatedAt: null };
  const workspace = workspaceSchema.parse(JSON.parse(row.data));
  if (workspace.documentStorage !== "split-v1") return { workspace, revision: row.revision, updatedAt: row.updated_at };
  const result = await db.prepare("SELECT draft_id, revision, job_description, resume, letter, updated_at FROM application_documents").all<DocumentRow>();
  return { workspace: hydrateApplicationDocuments(workspace, result.results), revision: row.revision, updatedAt: row.updated_at };
}

export async function loadApplicationDraftAtRevision(db: D1Database, draftId: string, revision: number) {
  const row = await db.prepare("SELECT data FROM career_revisions WHERE revision = ?").bind(revision).first<{ data: string }>();
  if (!row) return null;
  const workspace = workspaceSchema.parse(JSON.parse(row.data));
  const draft = workspace.drafts.find(item => item.id === draftId);
  if (!draft || workspace.documentStorage !== "split-v1") return draft || null;
  const version = await db.prepare("SELECT draft_id, revision, job_description, resume, letter, updated_at FROM application_document_versions WHERE draft_id = ? AND revision <= ? ORDER BY revision DESC LIMIT 1")
    .bind(draftId, revision).first<DocumentRow>();
  if (!version) return draft;
  return hydrateApplicationDocuments({ ...workspace, drafts: [draft] }, [version]).drafts[0];
}

export async function saveCareerWorkspace(db: D1Database, workspace: CareerWorkspace, baseRevision: number, now = new Date().toISOString()) {
  let parsed = workspaceSchema.parse(workspace);
  const current = await loadCareerWorkspace(db);
  if (current.revision !== baseRevision) return null;

  const nextRevision = baseRevision + 1;
  parsed = workspaceSchema.parse(await captureSubmissionTransitions(parsed, current.workspace, nextRevision, now));

  const slim = splitApplicationDocuments(parsed);
  const serialized = JSON.stringify(slim);
  if (new TextEncoder().encode(serialized).byteLength > MAX_REVISION_BYTES) throw new Error("The career archive is too large to save even after separating application documents.");

  const previousById = new Map(current.workspace.drafts.map(draft => [draft.id, draft]));
  const promoteLegacyDocuments = current.workspace.documentStorage !== "split-v1";
  const changed = parsed.drafts.filter(draft => {
    if (promoteLegacyDocuments) {
      const value = documents(draft);
      return Boolean(value.jobDescription || value.resume || value.letter);
    }
    const previous = previousById.get(draft.id);
    return !previous || !sameDocuments(previous, draft);
  });
  const statements: D1PreparedStatement[] = [
    db.prepare("INSERT INTO career_revisions (revision, data, updated_at) SELECT ?, ?, ? WHERE COALESCE((SELECT MAX(revision) FROM career_revisions), 0) = ?")
      .bind(nextRevision, serialized, now, baseRevision),
  ];

  for (const draft of changed) {
    const value = documents(draft);
    statements.push(
      db.prepare("INSERT INTO application_documents (draft_id, revision, job_description, resume, letter, updated_at) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM career_revisions WHERE revision = ? AND updated_at = ?) ON CONFLICT(draft_id) DO UPDATE SET revision = excluded.revision, job_description = excluded.job_description, resume = excluded.resume, letter = excluded.letter, updated_at = excluded.updated_at")
        .bind(draft.id, nextRevision, value.jobDescription, value.resume, value.letter, now, nextRevision, now),
      db.prepare("INSERT INTO application_document_versions (draft_id, revision, name, job_description, resume, letter, updated_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM career_revisions WHERE revision = ? AND updated_at = ?)")
        .bind(draft.id, nextRevision, draft.name, value.jobDescription, value.resume, value.letter, now, nextRevision, now),
    );
  }

  const results = await db.batch(statements);
  if (!results[0]?.meta.changes) return null;
  return { revision: nextRevision, updatedAt: now, workspace: parsed };
}

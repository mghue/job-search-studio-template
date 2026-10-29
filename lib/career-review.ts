import type { ApplicationDraft, CareerEntry, CareerWorkspace } from "./career";

export type TailoringEvidenceInput = {
  title: string;
  body: string;
  category: "Skills" | "Project portfolio" | "Experience";
};

/**
 * Record an owner's career detail and queue its use in the selected application.
 * A job requirement is never converted into a claim, and resume text is not
 * automatically appended: the pending request calls for a relevant revision.
 */
export function addTailoringEvidence(
  workspace: CareerWorkspace,
  draftId: string,
  input: TailoringEvidenceInput,
  now = new Date().toISOString(),
): CareerWorkspace {
  if (!input || typeof input.title !== "string" || typeof input.body !== "string") throw new Error("Enter a title and your career detail.");
  const title = input.title.trim(), body = input.body.trim();
  if (!title || title.length > 180) throw new Error("Use a career-detail title between 1 and 180 characters.");
  if (!body || body.length > 3000) throw new Error("Describe your career detail in 1 to 3,000 characters.");
  if (!["Skills", "Project portfolio", "Experience"].includes(input.category)) throw new Error("Choose Skills, Project portfolio, or Experience.");
  const draft = workspace.drafts.find(item => item.id === draftId);
  if (!draft) throw new Error("Select an existing application before adding career evidence.");
  if (workspace.entries.length >= 300) throw new Error("The career wiki has reached its 300-entry limit. Consolidate an existing entry before adding another.");
  if ((draft.editRequests?.length ?? 0) >= 30) throw new Error("This application has reached its 30-request limit. Review its existing requests before adding another.");
  const timestamp = Date.parse(now);
  if (!Number.isFinite(timestamp)) throw new Error("The career-detail date is invalid.");
  const recordedAt = new Date(timestamp).toISOString();
  const employer = draft.company || "Employer not yet entered";
  const role = draft.role || "Role not yet entered";
  const owner = workspace.profile.name || "Workspace owner";
  const evidence = `Owner-confirmed career detail supplied by ${owner} on ${recordedAt} while tailoring ${employer}: ${role}. The owner supplied and confirmed the information below; the target job posting is context, not evidence of experience.`;
  const sourceText = [
    `Career addition recorded: ${recordedAt}`,
    `Owner: ${owner}`,
    `Tailoring employer: ${employer}`,
    `Tailoring role: ${role}`,
    `Category: ${input.category}`,
    `Title: ${title}`,
    `Owner-confirmed detail: ${body}`,
  ].join("\n");
  const latestSource = [...workspace.sources].reverse().find(source => source.id.startsWith("tailoring-source-"));
  const appendedText = latestSource ? `${latestSource.text}${latestSource.text ? "\n\n" : ""}${sourceText}` : "";
  const reuseSource = latestSource && appendedText.length <= 35000 ? latestSource : undefined;
  if (!reuseSource && workspace.sources.length >= 80) throw new Error("The workspace has reached its 80-source limit and its latest tailoring source is full. Consolidate sources before recording this detail.");
  const sourceId = reuseSource?.id ?? `tailoring-source-${crypto.randomUUID()}`;
  const sources = reuseSource
    ? workspace.sources.map(source => source.id === sourceId ? { ...source, text: appendedText } : source)
    : [...workspace.sources, {
      id: sourceId,
      name: "Career details added during job tailoring",
      text: sourceText,
      disposition: "User-supplied source",
      note: "Career details supplied and confirmed by the workspace owner during application tailoring. Each dated addition records its target employer and role. Employer job requirements are not treated as the owner's experience.",
    }];
  const entryId = `tailoring-evidence-${crypto.randomUUID()}`;
  const entry: CareerEntry = {
    id: entryId,
    category: input.category,
    title,
    body,
    evidence,
    status: "User confirmed",
    tags: ["Tailoring addition", ...(draft.company ? [draft.company] : [])],
    sourceIds: [sourceId],
  };
  const text = [
    "Incorporate this owner-confirmed career detail into this application's resume where it matches the full posting. Select relevant facts and keep the wording accurate.",
    `Career evidence ID: ${entryId}`,
    title,
    body,
  ].join("\n\n");
  const request: NonNullable<ApplicationDraft["editRequests"]>[number] & { evidenceIds: string[] } = {
    id: `tailoring-request-${crypto.randomUUID()}`,
    text,
    status: "Open",
    createdAt: recordedAt,
    evidenceIds: [entryId],
  };
  return {
    ...workspace,
    sources,
    entries: [...workspace.entries, entry],
    drafts: workspace.drafts.map(item => item.id === draftId ? {
      ...item,
      status: "In review",
      editRequests: [...(item.editRequests ?? []), request],
    } : item),
  };
}

import type { ApplicationDraft, CareerEntry, CareerWorkspace } from "./career";
import type { Lead } from "./job-data";
import { compareSkills, findSkillHits, matchingCareerEvidence, type SkillTerm } from "./skill-overlap";
import { extractRequirementCandidates } from "./requirement-extraction";
import { atsHeading } from "./ats";

export type GapOccurrence = { draftId: string; leadId: string; company: string; role: string; url: string; context: string; full: boolean; inResume: boolean; importance: string };
export type SkillGap = { term: SkillTerm; evidence: CareerEntry[]; occurrences: GapOccurrence[]; status: "Missing from wiki" | "Missing from resumes" | "Documented" };
export function buildSkillGaps(workspace: CareerWorkspace, leads: Lead[], includeClosed = false) {
  const closed = new Set(leads.filter(l => l.stage.toLowerCase() === "closed").map(l => l.id));
  const rows = new Map<string, SkillGap>();
  for (const draft of workspace.drafts) {
    if (!includeClosed && closed.has(draft.leadId)) continue;
    const posting = draft.jobDescription?.trim();
    if (!posting) continue;
    const terms = compareSkills(draft.resume, posting, draft.customTerms || [], workspace.gapTerms || []);
    const requirements = [...(draft.requirements || []), ...extractRequirementCandidates(posting)];
    for (const term of terms) {
      let row = rows.get(term.id);
      if (!row) { row = { term: { id: term.id, label: term.label, aliases: term.aliases }, evidence: matchingCareerEvidence(workspace.entries, term), occurrences: [], status: "Documented" }; rows.set(term.id, row); }
      const hit = term.postingHits[0];
      const start = posting.lastIndexOf("\n", hit.start - 1) + 1;
      const end = posting.indexOf("\n", hit.end);
      const context = posting.slice(start, end < 0 ? undefined : end).trim();
      const matching = requirements.filter(r => findSkillHits(r.text, term).length);
      row.occurrences.push({ draftId: draft.id, leadId: draft.leadId, company: draft.company, role: draft.role, url: draft.url, full: draft.jobDescriptionKind === "Full posting", inResume: term.resumeHits.length > 0, importance: matching.some(r => r.importance === "Required") ? "Required" : matching.some(r => r.importance === "Preferred") ? "Preferred" : matching.length ? "Responsibility" : "Mentioned", context: context.length <= 650 ? context : posting.slice(Math.max(start, hit.start - 180), hit.end + 350) });
    }
  }
  for (const row of rows.values()) row.status = !row.evidence.length ? "Missing from wiki" : row.occurrences.some(o => !o.inResume) ? "Missing from resumes" : "Documented";
  return [...rows.values()].sort((a, b) => new Set(b.occurrences.map(o => o.leadId || o.draftId)).size - new Set(a.occurrences.map(o => o.leadId || o.draftId)).size || a.term.label.localeCompare(b.term.label));
}

export function saveGapEvidence(workspace: CareerWorkspace, row: SkillGap, body: string, confirmed: boolean, now = new Date().toISOString()) {
  const explanation = body.trim();
  if (!confirmed || explanation.length < 10 || explanation.length > 2000) throw new Error("Confirm this is your experience and add a 10–2,000 character explanation.");
  if (workspace.entries.length >= 300) throw new Error("Your wiki has reached its 300-record limit. Consolidate existing records first.");
  const id = crypto.randomUUID();
  const entry: CareerEntry = { id, pendingRecalculation: true, category: "Skills", title: row.term.label, body: explanation, status: "User confirmed", evidence: `Confirmed by the owner on ${now} in Skills gaps. Relevant employer postings: ${row.occurrences.slice(0, 5).map(o => `${o.company}: ${o.url}`).join("; ")}`.slice(0, 3000), tags: ["Skills gaps", row.term.label], sourceIds: [] };
  // Skill capture is save-only. Matching stays unchanged until explicitly requested.
  return { ...workspace, entries: [...workspace.entries, entry] };
}

/** Exact owner-approved wording goes into a conventional Skills section. No generated proficiency. */
export function skillResumePreview(draft: ApplicationDraft, term: SkillTerm, entry: CareerEntry) {
  if (draft.status === "Submitted") throw new Error("Submitted resumes are preserved.");
  if (draft.jobDescriptionKind !== "Full posting" || !draft.jobDescription?.trim()) throw new Error("Capture the full posting before updating this resume.");
  if (!draft.resume.trim()) throw new Error("Create a resume first in Application Review.");
  if (!["User confirmed", "Resume supported"].includes(entry.status) || !matchingCareerEvidence([entry], term).length) throw new Error("Select documented career evidence for this skill.");
  if (!findSkillHits(draft.jobDescription, term).length) throw new Error("This skill is not mentioned in the saved posting.");
  if (findSkillHits(draft.resume, term).length) throw new Error("This resume already mentions this skill.");
  if (!entry.body.trim() || entry.body.trim().length > 2000) throw new Error("Add a concise skill-specific example before inserting this evidence into a resume.");
  const addition = `- ${term.label}: ${entry.body.trim().replace(/\s+/g, " ")}`;
  const lines = draft.resume.split("\n");
  const section = lines.findIndex(line => atsHeading(line) === "Skills");
  if (section >= 0) {
    let end = lines.findIndex((line, i) => i > section && Boolean(atsHeading(line)));
    if (end < 0) end = lines.length;
    while (end > section + 1 && !lines[end - 1].trim()) end--;
    lines.splice(end, 0, addition);
  } else lines.push("", "Skills", addition);
  const resume = lines.join("\n");
  if (resume.length > 20000) throw new Error("This addition exceeds the resume length limit.");
  return { resume, addition };
}

export function applySkillToResumes(workspace: CareerWorkspace, row: SkillGap, entryId: string, draftIds: string[], now = new Date().toISOString()) {
  const entry = workspace.entries.find(e => e.id === entryId);
  if (!entry) throw new Error("Career evidence no longer exists. Reload this page.");
  const selected = new Set(draftIds);
  if (!selected.size) throw new Error("Select at least one resume to update.");
  if ([...selected].some(id => !workspace.drafts.some(d => d.id === id))) throw new Error("A selected resume no longer exists.");
  return { ...workspace, drafts: workspace.drafts.map(d => {
    if (!selected.has(d.id)) return d;
    const preview = skillResumePreview(d, row.term, entry);
    const editRequests = d.editRequests?.map(r => {
      if (r.id !== `skill-gap:${d.id}` || r.status !== "Open" || !r.evidenceIds?.includes(entryId)) return r;
      const remaining = r.evidenceIds.filter(id => id !== entryId);
      return remaining.length ? { ...r, evidenceIds: remaining } : { ...r, status: "Addressed" as const };
    });
    return { ...d, resume: preview.resume, resumeUpdatedAt: now, status: "In review" as const, editRequests };
  }) };
}

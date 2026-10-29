import { z } from "zod";
export const skillGroups = ["AV design and commissioning", "Audio and DSP", "Video, broadcast and streaming", "Lighting and show control", "AV networking", "Conferencing and signage", "AI, automation and software", "Security and reliability", "Leadership and operations", "Certifications and training", "Other skills"] as const;

export const categories = ["Profile", "Experience", "Client portfolio", "Project portfolio", "Venue portfolio", "Skills", "Achievements", "Workshop notes", "Review queue", "Application strategy", "Historical reference"] as const;
export const evidenceStates = ["User confirmed", "Resume supported", "Needs confirmation", "Excluded"] as const;
const short = z.string().max(500);
const calendarDate = z.string().max(10).refine(s => !s || (/^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().slice(0,10) === s), "Use a valid calendar date");
const applicationPlan = z.object({nextAction:z.string().max(500),dueDate:calendarDate,followUpDate:calendarDate,submittedOn:calendarDate,interviewDate:calendarDate});
const source = z.object({ id: short, name: short, text: z.string().max(35000), disposition: short, note: z.string().max(1500) });
const entry = z.object({ relatedEntryIds: z.array(short).max(20).optional(), skillGroup: z.enum(skillGroups).optional(), pendingRecalculation: z.boolean().optional(), id: short, category: z.enum(categories), title: z.string().min(1).max(220), body: z.string().max(12000), evidence: z.string().max(3000), status: z.enum(evidenceStates), tags: z.array(short).max(30), sourceIds: z.array(short).max(30) });
export const matchStates = ["Unreviewed", "Supported", "Partial", "Gap"] as const;
const requirement = z.object({ id: short, text: z.string().min(1).max(1200), importance: z.enum(["Required", "Preferred", "Responsibility"]), match: z.enum(matchStates), evidenceIds: z.array(short).max(20), note: z.string().max(3000) });
const editRequest = z.object({ id: short, text: z.string().min(1).max(4000), status: z.enum(["Open", "Addressed"]), createdAt: z.string().datetime(), evidenceIds:z.array(short).max(20).optional() });
const jobPosting = z.object({title:short,sourceUrl:z.string().url().max(2000).refine(s=>s.startsWith("https://")),location:short,datePosted:short,payRange:z.string().max(3000),payBasis:short,retrievedAt:z.string().datetime(),method:short,wordCount:z.number().int().nonnegative(),hash:z.string().regex(/^[a-f0-9]{64}$/),status:z.literal("full"),applicationDetails:z.string().max(30000).optional()});
const claudeReview = z.object({model:z.string().max(120),createdAt:z.string().datetime(),analysis:z.string().max(8000),remainingGaps:z.array(z.string().max(1000)).max(30),evidenceIds:z.array(short).max(100)});
const changeDecision = z.object({id:short,createdAt:z.string().datetime(),baselineRevision:z.number().int().nonnegative(),status:z.enum(["Accepted","Rejected"]),before:z.string().max(4000),after:z.string().max(4000),note:z.string().max(1000)});
const submissionSnapshot = z.object({id:short,capturedAt:z.string().datetime(),workspaceRevision:z.number().int().positive(),fingerprintVersion:z.literal("sha256-utf8-v1"),resumeHash:z.string().regex(/^[a-f0-9]{64}$/),resumeWordCount:z.number().int().nonnegative(),postingHash:z.string().regex(/^[a-f0-9]{64}$/).optional(),resumeBasisHash:z.string().regex(/^[a-f0-9]{64}$/).optional(),resumeUpdatedAt:z.string().datetime().optional(),submittedOn:calendarDate});
export const applicationOutcomeStages = ["Screening", "Interview", "Offer", "Rejected", "Withdrawn", "No response"] as const;
const applicationOutcome = z.object({stage:z.enum(applicationOutcomeStages),updatedAt:z.string().datetime(),note:z.string().max(4000)});
export const applicationDraftSchema = z.object({claudeReview:claudeReview.optional(), id: short, name: z.string().min(1).max(200), company: short, role: short, leadId: short, url: z.string().max(2000).refine(s => !s || /^https?:\/\//i.test(s), "Use an http or https job URL"), status: z.enum(["Working draft", "In review", "Ready to apply", "Submitted"]), resume: z.string().max(20000), letter: z.string().max(12000), notes: z.string().max(8000), jobDescription: z.string().max(60000).optional(), checkedOn: z.string().max(10).refine(s => !s || /^\d{4}-\d{2}-\d{2}$/.test(s), "Use YYYY-MM-DD").optional(), requirements: z.array(requirement).max(50).optional(), jobDescriptionKind: z.enum(["Saved summary / unverified", "Full posting"]).optional(), editRequests: z.array(editRequest).max(30).optional(), jobPosting:jobPosting.optional(), resumeBasisHash:z.string().regex(/^[a-f0-9]{64}$/).optional(), resumeUpdatedAt:z.string().datetime().optional(), customTerms:z.array(z.string().trim().min(2).max(60).refine(s=>!/[\r\n]/.test(s))).max(20).optional(), applicationPlan:applicationPlan.optional(), changeDecisions:z.array(changeDecision).max(100).optional(), submissionSnapshots:z.array(submissionSnapshot).max(100).optional(), outcome:applicationOutcome.optional() });
export const workspaceSchema = z.object({ documentStorage: z.literal("split-v1").optional(), gapTerms: z.array(z.string().trim().min(2).max(60).refine(s => !/[\r\n]/.test(s))).max(100).optional(), profile: z.object({ name: short, headline: short, location: short, email: short, phone: short, linkedin: short, summary: z.string().max(4000) }), sources: z.array(source).max(200), entries: z.array(entry).max(300), drafts: z.array(applicationDraftSchema).max(100) }).superRefine((value, ctx) => {
  for (const key of ["sources", "entries", "drafts"] as const) if (new Set(value[key].map(x => x.id)).size !== value[key].length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate ${key} identifiers` });
  const ids = new Set(value.sources.map(x => x.id));
  if (value.entries.some(x => x.sourceIds.some(id => !ids.has(id)))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "An evidence source is missing" });
  const entries = new Map(value.entries.map(e => [e.id, e]));
  if(value.entries.some(e=>(e.relatedEntryIds || []).some(id=>id===e.id || !entries.has(id)))) ctx.addIssue({code:z.ZodIssueCode.custom,message:"A related career evidence link is invalid"});
  for (const d of value.drafts) {
    if ((d.editRequests || []).some(r => (r.evidenceIds || []).some(id => !entries.has(id)))) ctx.addIssue({code:z.ZodIssueCode.custom,message:"An edit request refers to missing career evidence"});
    const requirements = d.requirements || [];
    if (new Set(requirements.map(r => r.id)).size !== requirements.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Duplicate requirement identifiers" });
    for (const r of requirements) {
      if (r.evidenceIds.some(id => !entries.has(id))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A requirement refers to missing career evidence" });
      if (r.match === "Supported" && !r.evidenceIds.some(id => ["User confirmed", "Resume supported"].includes(entries.get(id)?.status || ""))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Supported requirements need confirmed or resume-supported career evidence" });
    }
  }
});
export type CareerWorkspace = z.infer<typeof workspaceSchema>;
export type CareerEntry = CareerWorkspace["entries"][number];
export type ApplicationDraft = CareerWorkspace["drafts"][number];
export type JobRequirement = z.infer<typeof requirement>;
export const emptyWorkspace: CareerWorkspace = { profile: { name: "", headline: "", location: "", email: "", phone: "", linkedin: "", summary: "" }, sources: [], entries: [], drafts: [] };

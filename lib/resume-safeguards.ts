import type { CareerEntry } from "./career";
import { findSkillHits, matchingCareerEvidence, skillTerms } from "./skill-overlap";

export type ResumeLineChange = {
  id: string;
  beforeStart: number;
  afterStart: number;
  beforeLines: string[];
  afterLines: string[];
};

export type ResumeSafeguardFinding = {
  id: string;
  kind: "number" | "evidence" | "seniority";
  title: string;
  detail: string;
};

const seniority = /\b(?:senior|sr\.?|principal|head|manager|director|chief|vice president|vp|architect|supervisor|executive|officer)\b|\b(?:lead|staff)\s+(?:av|audio|video|broadcast|media|systems?|technical|technology|engineering|engineer|support|operations?|production|program|project|product|manager|specialist|architect|technician)\b/gi;
const exactNumber = /(?:[$£€]\s*)?\b\d[\d,]*(?:\.\d+)?(?:\s?(?:%|\+|[kKmMbB]))?/g;

function stableId(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Line-oriented LCS diff for the bounded plain-text resumes stored by Studio. */
export function resumeLineChanges(before: string, after: string): ResumeLineChange[] {
  if (before === after) return [];
  const left = before.split(/\r?\n/), right = after.split(/\r?\n/);
  // Normal resumes are far below this bound. A deliberately newline-heavy
  // document falls back to one reviewable block instead of allocating a huge table.
  if (left.length * right.length > 360_000) {
    return [{
      id: `change-${stableId(`${before}\u0000${after}`)}`,
      beforeStart: 0,
      afterStart: 0,
      beforeLines: left,
      afterLines: right,
    }];
  }
  const table = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1));
  for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--) {
    table[i][j] = left[i] === right[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
  const changes: ResumeLineChange[] = [];
  let i = 0, j = 0;
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && left[i] === right[j]) { i++; j++; continue; }
    const beforeStart = i, afterStart = j, beforeLines: string[] = [], afterLines: string[] = [];
    while (i < left.length || j < right.length) {
      if (i < left.length && j < right.length && left[i] === right[j]) break;
      if (j >= right.length || (i < left.length && table[i + 1][j] >= table[i][j + 1])) beforeLines.push(left[i++]);
      else afterLines.push(right[j++]);
    }
    const key = `${beforeStart}:${afterStart}:${beforeLines.join("\n")}\u0000${afterLines.join("\n")}`;
    changes.push({ id: `change-${stableId(key)}`, beforeStart, afterStart, beforeLines, afterLines });
  }
  return changes;
}

function tokenCounts(text: string) {
  const counts = new Map<string, number>();
  for (const raw of text.match(exactNumber) || []) {
    const token = raw.replace(/\s+/g, "");
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  return counts;
}

function countDifference(primary: Map<string, number>, secondary: Map<string, number>) {
  return [...primary].flatMap(([token, count]) => Array(Math.max(0, count - (secondary.get(token) || 0))).fill(token));
}

function terms(text: string) {
  return new Set((text.match(seniority) || []).map(term => term.toLowerCase().replace(/\.$/, "")));
}

/**
 * Conservative local checks. A finding means "review this change", never that a
 * claim is false or that an employer ATS will reject it.
 */
export function resumeSafeguards(before: string, after: string, entries: CareerEntry[]): ResumeSafeguardFinding[] {
  if (before === after) return [];
  const findings: ResumeSafeguardFinding[] = [];
  const previousNumbers = tokenCounts(before), nextNumbers = tokenCounts(after);
  const addedNumbers = countDifference(nextNumbers, previousNumbers);
  const removedNumbers = countDifference(previousNumbers, nextNumbers);
  if (addedNumbers.length) findings.push({
    id: `numbers-added-${stableId(addedNumbers.join("|"))}`,
    kind: "number",
    title: "New exact values need evidence",
    detail: `Added ${[...new Set(addedNumbers)].join(", ")}. Confirm every value and its scope against the career wiki or source document.`,
  });
  if (removedNumbers.length) findings.push({
    id: `numbers-removed-${stableId(removedNumbers.join("|"))}`,
    kind: "number",
    title: "Existing values changed or disappeared",
    detail: `Missing ${[...new Set(removedNumbers)].join(", ")}. Confirm the change was intentional; dates, scale and outcomes are protected facts.`,
  });

  const unsupported = skillTerms.filter(term =>
    findSkillHits(before, term).length === 0
    && findSkillHits(after, term).length > 0
    && matchingCareerEvidence(entries, term).length === 0,
  );
  if (unsupported.length) findings.push({
    id: `unsupported-${stableId(unsupported.map(term => term.id).join("|"))}`,
    kind: "evidence",
    title: "New terms have no matching confirmed evidence",
    detail: `${unsupported.slice(0, 12).map(term => term.label).join(", ")}${unsupported.length > 12 ? ` and ${unsupported.length - 12} more` : ""}. A text match is not proof of proficiency; link real evidence or remove the claim.`,
  });

  const priorSeniority = terms(before), addedSeniority = [...terms(after)].filter(term => !priorSeniority.has(term));
  if (addedSeniority.length) findings.push({
    id: `seniority-${stableId(addedSeniority.join("|"))}`,
    kind: "seniority",
    title: "New seniority or title language",
    detail: `Added ${addedSeniority.join(", ")}. Do not change a historical job title or imply a higher level without owner-confirmed evidence.`,
  });
  return findings;
}

/** Restore one reviewed block only when the current text still matches the preview. */
export function restoreResumeChange(current: string, change: ResumeLineChange) {
  const lines = current.split(/\r?\n/);
  const actual = lines.slice(change.afterStart, change.afterStart + change.afterLines.length);
  if (actual.length !== change.afterLines.length || actual.some((line, index) => line !== change.afterLines[index])) {
    throw new Error("The resume changed after this comparison. Reload the saved version and review the change again.");
  }
  lines.splice(change.afterStart, change.afterLines.length, ...change.beforeLines);
  return lines.join("\n");
}

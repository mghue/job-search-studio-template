import { highlightSegments, type HighlightRange } from "../lib/skill-overlap";

export function SkillHighlights({ text, ranges }: { text: string; ranges: HighlightRange[] }) {
  return <>{highlightSegments(text, ranges).map((segment, i) => segment.hit
    ? <mark key={i} className={`skill-highlight skill-${segment.hit.kind}`} data-skill-id={segment.hit.skillId}
        title={`${segment.hit.label}: ${segment.hit.kind === "shared" ? "mentioned in both documents" : "mentioned in posting, not found in resume"}`}>{segment.text}</mark>
    : segment.text)}</>;
}

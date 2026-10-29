# Resume writing guidance

Claude receives an adapted editorial workflow with every individual and batch
resume request; this is an API prompt integration, not a claim that installing
a local Claude Code skill changes the hosted API.

Source: https://github.com/yanliudesign/offer-toolkit-skill
Pinned revision: f66c4b75dd68da409197ffc06c9807209037ce41
Reviewed: 2026-10-09 (America/Los_Angeles)
License: MIT, copyright (c) 2026 yanliudesign; see THIRD_PARTY_NOTICES.md.

Reviewed files: SKILL.md; resume-skill/SKILL.md, guides/writing-tips.md,
prompts/beautify.md, schema/resume-data.md; job-description-skill/SKILL.md,
prompts/jd-decoder.md, prompts/resume-tailor.md and frameworks/resume-tailoring.md.

Adapted principles: diagnose before rewriting; map full-posting priorities to
actual evidence; preserve participation versus leadership; specific action,
method, result/scope bullets; select relevant accomplishments; short summary;
standard headings, reverse chronology, grouped skills and one-column content;
explain representative changes and remaining gaps. Shared guidance lives in
lib/claude-resume.ts and reaches both proposal and batch endpoints.

Follow the candidate's explicit editorial choices. Use appropriate, consistent tense.
Existing confirmed numbers require no repeated confirmation; uncertain facts
stay out of the resume and generate focused questions. All credentials remain.
No keyword-density quotas, invented match scores, interview probabilities,
standalone HTML templates, mandatory bilingual reports, extra permissions or
third-party scripts were imported. ATS outcomes are never guaranteed.

Resume default: live-available claude-sonnet-5-5, then another available Sonnet,
then the configured general model or first available account model. Explicit
ANTHROPIC_RESUME_MODEL overrides must also be live-available. The user can
select another model. Opus maintenance remains independent. Resume proposals
over 900 words cannot be applied/saved until shortened; the target is 650-850
words, not a guarantee of PDF page count. Wiki edits never trigger generation.

Sonnet 5.5 resume calls explicitly use medium effort and a 16,000-token ceiling
covering thinking and the complete structured reply. Other selectable models
receive no unsupported effort parameter. Complete-response and word-count
validation still apply; increasing the ceiling does not increase resume length.

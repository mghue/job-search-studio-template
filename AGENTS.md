# Development handoff

Read README.md, docs/SETUP.md, docs/ARCHITECTURE.md and CLAUDE.md before editing. Keep the existing application features and make focused changes.

This is a blank single-owner template. Never copy personal source history, records, resumes, credentials, project identifiers, deployment bindings or browser state into it. Use synthetic test data only. Keep runtime files, local databases and secrets ignored.

Preserve manual saves, evidence provenance, immutable history and atomic revision checks. Career evidence and job requirements are separate. Adding evidence must not automatically rewrite resumes. Preserve the retired paid-action endpoints unless explicitly asked to implement and review a replacement.

Each installation needs a separate empty D1 database and authenticated owner access. Shared sign-in does not provide tenant isolation. Do not add public hosting, invitations, automatic deployment, production data changes or credential creation as a side effect of source work.

Use npm run typecheck, npm test and relevant build checks in an authorized isolated environment. Report exactly what ran. lib/project-source.generated.ts intentionally has no historical source; the optional audit exporter must only read reviewed application files and must never include runtime data or secrets.

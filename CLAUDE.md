# Job Search Studio development guide

The app supports job leads, career evidence, skills, application planning, resume review and saved history. Preserve these workflows, themes, mobile usability and readable resume content.

## Structure

- app/: pages and APIs on Vinext/Cloudflare Workers.
- components/: career, resume, application and UI components.
- lib/: schemas, evidence rules, revision storage and posting validation.
- db/schema.ts and drizzle/: database schema and schema-only migrations.
- build/ and scripts/: tracked development integration and build helpers.

## Invariants

The template starts blank. Names, contact details, employers, titles, credentials, dates and metrics must come from the installation owner's supplied evidence. Do not infer them from job requirements or fixtures. Keep client work distinct from direct employment and preserve team attribution and documented skill scope.

Resume edits require review and explicit saves. Preserve revision conflict handling, undo, history and In review status. Do not submit applications, contact employers or run paid APIs as a verification step. Existing paid POST routes are retired; keep them inert.

## Development and hosting

Use Node 22.13+ and npm ci with the included lockfile. Run npm run typecheck and npm test, then relevant build checks. Never commit dependencies, .dev.vars, .env files, runtime state, databases, private documents or host credentials.

Each owner must configure a distinct database and an owner-only authentication gateway before hosting. Local mock sign-in is only for loopback development. The source contains no production Site identity. A new deployment and credentials require a deliberate setup for that installation; GitHub changes do not deploy it.

The source snapshot is intentionally empty. If a source audit is needed, use the reviewed optional exporter after reviewing the complete tree for secrets and personal content. Keep third-party license notices and do not imply a broader application license.

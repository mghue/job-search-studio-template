<img src="public/favicon.svg" width="64" height="64" alt="Job Search Studio icon" />

# Job Search Studio

A blank, single-owner workspace for job leads, career evidence, skills, application planning, resume review and saved document history.

Each person must use a separate installation with their own empty database and authentication. This application stores one shared workspace per database; it does not isolate several users in one installation.

## Start your own workspace

Read [setup](docs/SETUP.md), use Node 22.13+ and the included npm lockfile, then install dependencies in your own development environment:

```sh
npm ci
npm run typecheck
npm test
npm run dev
```

Initialize a new local D1 database from the schema-only migrations before using data features. First run contains an empty profile, search brief, leads, career evidence, sources, applications and reports. Enter your own details through the profile and search brief editors.

## What is included

- React and TypeScript with Vinext, Cloudflare Workers and D1.
- Manual lead management, full-posting import, career evidence and application review.
- Revision checks, saved history, local draft recovery and evidence safeguards.
- Synthetic regression fixtures, licensed fonts and third-party notices.

The current workflow uses your existing assistant conversation for drafting. Its historical in-site paid AI POST endpoints return HTTP 410 and make no paid calls. Optional server-side API configuration names remain documented for development; adding a key alone does not reactivate those endpoints.

No live database, personal documents, credentials, production project identifier or deployment destination is included. No deployment automation is configured. Source history starts fresh for this template.

See [architecture](docs/ARCHITECTURE.md), [application workflow](docs/APPLICATION_GUIDE.md), and [development handoff](AGENTS.md). Third-party notices and asset licenses are retained. No new open-source license is granted for the application itself.

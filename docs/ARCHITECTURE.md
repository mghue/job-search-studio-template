# Architecture

React/TypeScript runs on Vinext and Cloudflare Workers. DB is a Cloudflare D1 binding. app/ contains pages and APIs, components/ provides the UI, lib/ contains validation and storage rules, and db/ plus drizzle/ define the schema.

Each database stores one search profile, lead board and revisioned career workspace. Queries are not scoped by an authenticated user's ID. Use a separate installation for every owner; sign-in alone does not create tenant isolation.

The hosted gateway supplies trusted ChatGPT identity and must restrict all pages and APIs to the owner. Loopback preview has synthetic mock sign-in. No production project identifier, database ID, URL, secret, connector session or runtime data is distributed. The optional connector-preview adapter has no grants without its own explicitly configured session.

Application requirements link to career evidence. Excluded, historical and unconfirmed evidence remains outside drafting. Manual saves, immutable revisions, optimistic concurrency and stale-proposal checks protect documents. New evidence never silently rewrites existing resumes.

The current UI asks an existing assistant conversation to help with drafting. Historical paid AI POST endpoints are retired with HTTP 410. Retained helpers are server-side only. The maintenance source snapshot is empty and contains no historical nested source.

Tests contain synthetic records only; fixtures are not imported or seeded into the running application. Fonts and bundled integration source retain their original license notices.

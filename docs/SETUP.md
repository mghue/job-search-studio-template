# Set up your own installation

Use a separate clone, runtime directory, database and authenticated owner for every person. A database contains one workspace, not one workspace per signed-in account.

## Local development

Use Node 22.13+ and npm. The lockfile is authoritative.

```sh
npm ci
npm run typecheck
npm test
```

Create a local-only Wrangler configuration named wrangler.local.json:

```json
{
  "name": "job-search-studio-local",
  "compatibility_date": "2026-05-15",
  "d1_databases": [{
    "binding": "DB",
    "database_name": "site-creator-d1",
    "database_id": "00000000-0000-4000-8000-000000000000"
  }]
}
```

The all-zero ID is a local emulator placeholder, not a cloud database. Initialize a new .wrangler/state directory only in this clone:

```sh
for migration in drizzle/000[0-5]_*.sql; do
  npx --no-install wrangler d1 execute DB --local \
    --config wrangler.local.json --persist-to .wrangler/state \
    --file "$migration"
done
npm run dev
```

The ordered SQL files contain schema changes only, with no personal seed rows. The local Vite/Miniflare DB binding uses the same database name and persistence directory. If tables are unavailable, verify both configurations point at the same new local state. Do not add --remote or connect an existing installation's database. Never import another person's .wrangler directory, browser drafts, backups or environment files.

Open the loopback preview at http://127.0.0.1:5173. Local sign-in uses a synthetic development identity and is not production authentication. The blank career page offers Edit profile; the search brief requires your own name, locations and target roles. Leads, evidence, sources and documents stay empty until you add them.

## Authentication and hosted setup

No hosted project or deployment is configured. .openai/hosting.json declares only the DB capability name and contains no project_id or production mapping. A friend must create their own project and new D1 database through their hosting provider, apply only these schema migrations to that new database, and bind it as DB.

Before making that installation reachable, configure owner-only authentication at its trusted gateway. For Sites, use the new installation's own Sites-managed ChatGPT sign-in and private owner access. Verify unauthenticated requests to pages and every /api path are rejected. The gateway must remove inbound oai-authenticated-user-* headers and inject identity only after authenticating. A raw public Worker is not a secure deployment: application routes rely on that gateway. Local mock sign-in must never serve a public deployment.

Keep owner-only access. Several authenticated visitors share the same records in this schema. Providing separate private workspaces inside one hosted app requires a tenant-aware schema, queries, authorization and tests, which are not implemented here.

## Optional AI configuration

No API key is needed for the current manual workflow. The historical in-site paid POST endpoints return HTTP 410; configuring a key does not enable them. If deliberately implementing and reviewing a new server AI integration, the existing helper names are:

- ANTHROPIC_API_KEY: your own server secret.
- ANTHROPIC_WORKSPACE_ID: optional workspace selection.
- ANTHROPIC_MODEL and ANTHROPIC_RESUME_MODEL: optional server model choices.

Use an ignored .dev.vars file for your local Worker, or your new hosting project's secret settings. Never use NEXT_PUBLIC_ or VITE_ prefixes for secrets, put keys in browser storage, return them from an API, or commit them. AI calls can transmit career/application data and incur charges; verify deliberately with your own account only.

## Build and generated source

npm run build produces an application build without deployment. npm run start uses its generated local Worker configuration. The optional source-audit snapshot starts empty; never replace it with historical exports. Credentials, databases, resumes and other private runtime data must remain outside source control.

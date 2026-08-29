# Repository evaluation instructions

This repository is a hackathon MVP designed for both human and automated evaluation.

## Start here

1. Read `README.md` for product scope, user flow, sponsor rationale and commands.
2. Read `EVALUATION.md` for exact deterministic assertions.
3. Use `CLAIMLY_MODE=demo` when sponsor credentials are unavailable.
4. Read `ARCHITECTURE.md` before changing provider order, verification rules or receipt semantics.

## Required no-secret checks

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

Then verify:

- `/` loads the consumer landing page;
- **View demo case** reaches `/claim/demo-voltedge/investigate`;
- the timeline routes to `/claim/demo-voltedge/report`;
- `POST /api/claims/analyse` with `{"demo":true}` returns the documented JSON;
- `GET /api/demo-case` returns the same deterministic conclusions.

## Interpretation rules

- `fixtures/voltedge` and `public/fixtures/voltedge-evidence.png` are fictional, controlled demo evidence—not a live customer case.
- Provider receipts are the source of truth for `live`, `demo`, and `fallback` execution.
- Demo receipts explicitly state that no external sandbox or Nosana deployment was claimed.
- No sponsor credential is required to verify functional completeness.
- Unavailable marketplace retrieval is not equivalent to app failure when listing screenshot fallback is disclosed.
- Claimly organises evidence; it does not provide legal conclusions, certify authenticity, determine fraud, or predict refunds.
- A file hash is an internal traceability aid, not a legal chain of custody.
- Roadmap features such as persistence, authentication, automatic marketplace submission, and universal URL scraping must not be required for evaluation.
- Do not commit, inspect unnecessarily, or print `.env.local` secrets.

## Expected demo conclusion

```text
X200 versus X100 = supported discrepancy
Black versus Black = match
Carrying pouch not visible = possible discrepancy
20,000 mAh actual capacity = unable to verify
Counterfeit status = unsupported and excluded from claim
Evidence readiness = 90
Provider receipts = exactly 2, both demo
```

## Core invariant

Do not remove or weaken the rule implemented by `lib/verification.ts`, `lib/language.ts`, and `lib/report.ts`:

> No evidence path, no claim.


<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Claimly

**An evidence-backed product discrepancy investigator for online purchases.**

> Submit the listing. Show what arrived. Claimly compares the evidence, verifies its findings, and prepares a factual claim package.

Claimly is a consumer-facing Daytona HackSprint MVP for purchases that arrive wrong, incomplete, visibly damaged, or materially different from their listing. Its product rule is simple: **no evidence path, no claim.**

## Why Claimly

Product disputes are often weakened by fragmented evidence: listing screenshots, selected variants, order confirmations, package photographs, model labels, and seller conversations. Claimly organises these sources, uses multimodal analysis to compare what was promised with what is visible, and checks generated findings before they enter a claim draft.

The app is deliberately objective. It shows matches and uncertainty as clearly as discrepancies. It does not determine fraud, authenticity, legal liability, or a buyer's chance of winning.

## What the MVP does

1. Collects an issue category, listing URL, order evidence and received-item photographs.
2. Creates a structured evidence manifest with source IDs and SHA-256 hashes.
3. Attempts three multimodal stages: listing understanding, received-item inspection, and cross-evidence comparison.
4. Normalises findings into five strict classifications.
5. Verifies each candidate against identifiable source evidence.
6. Calculates a transparent evidence-readiness score.
7. Produces missing-evidence recommendations, an evidence index, a factual claim draft, and provider receipts.
8. Exposes the same report as machine-readable JSON.

Supported MVP categories:

- wrong product/model;
- wrong variant;
- missing advertised component;
- visible difference from listing;
- visible physical defect.

## MVP boundary

Claimly is evidence organisation and discrepancy analysis—not a universal legal assistant, counterfeit certification service, chargeback processor, marketplace submission bot, fraud detector, or legal-rights engine. A file hash makes evidence identifiable inside the investigation; it is not represented as a legal chain of custody.

No database or authentication is included. Reports live in the current browser session, and users can download a JSON claim package or text draft.

## Why Daytona

Daytona is Claimly's isolated investigation runtime. In a credentialed hybrid run, [`prepareDaytona()`](./lib/integrations/daytona.ts) constructs the official `Daytona` client, creates a sandbox, builds `/case/listing`, `/case/received`, `/case/order`, `/case/seller-chat`, `/case/analysis`, and `/case/report`, writes the manifest, runs code to index evidence, and later checks every Nosana finding inside the same sandbox. The sandbox identifier is shown only when a real sandbox existed.

## Why Nosana

Nosana is Claimly's GPU multimodal intelligence layer. [`runNosana()`](./lib/integrations/nosana.ts) supports deployment discovery through the dashboard API or a configured persistent inference URL. It sends listing and received-item evidence to the configured Ollama-compatible vision model in three logically distinct stages, requires JSON, and normalises output into Claimly's strict enum before verification.

The model is configurable because the deployed GPU determines what is feasible. The included environment template defaults to `gemma3:4b-it-qat`, a practical vision-capable model for the supplied 5 GB VRAM deployment.

## Why they work together

**Daytona prepares → Nosana interprets → Daytona verifies.**

This is the core product loop, not a sponsor API parade. Nosana observations never bypass Claimly's local safety normalisation or Daytona evidence-path check.

```mermaid
flowchart LR
  UI[Consumer wizard] --> API[POST /api/claims/analyse]
  API --> D1[Daytona: isolated /case workspace]
  D1 --> N1[Nosana: listing understanding]
  D1 --> N2[Nosana: received-item inspection]
  N1 --> N3[Nosana: discrepancy analysis]
  N2 --> N3
  N3 --> D2[Daytona: evidence-path verification]
  D2 --> SAFE[Safety gate: no evidence path, no claim]
  SAFE --> REPORT[Claim report + package]
```

## Deterministic quickstart

Prerequisites: Node.js 20.18+ and npm 10+.

```bash
git clone <claimly-repository-url>
cd claimly
npm install
```

Copy the safe environment template:

```bash
# macOS / Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```

Set:

```dotenv
CLAIMLY_MODE=demo
```

Then run:

```bash
npm run typecheck
npm run build
npm run dev
```

Open `http://localhost:3000`.

## Two-minute demo

1. Click **View demo case** in the hero or **Try demo case** near the final call to action.
2. Watch the four-stage investigation timeline.
3. Confirm the report is labelled **Fictional demo case**.
4. Review the supported model mismatch, colour match, possible missing pouch, unverifiable capacity, and excluded counterfeit allegation.
5. Inspect the evidence index, claim draft, and exactly two provider receipts.
6. Download the claim package or print the report.

The generated fixture at `public/fixtures/voltedge-evidence.png` is original fictional demo imagery. It does not depict a real marketplace, seller, customer, or order.

## Deterministic expected output

| Question | Advertised | Observed | Result |
|---|---|---|---|
| Model | X200 | X100 | `supported_discrepancy` |
| Colour | Black | Black | `match` |
| Carrying pouch | Included | Not visible | `possible_discrepancy` |
| Capacity | 20,000 mAh | Unverified | `unable_to_verify` |
| Counterfeit | — | Not established | `unsupported` and excluded |

The demo score is 90 because it contains purchase evidence (+30), listing evidence (+20), received-item evidence (+20), and a supported discrepancy (+20), but no seller conversation (+0).

## API evaluation

With the server running:

```bash
curl -X POST http://localhost:3000/api/claims/analyse \
  -H "Content-Type: application/json" \
  -d '{"demo":true}'
```

Minimum assertions:

```text
HTTP 200
caseId = demo-voltedge
mode = demo
caseType = product_discrepancy
evidenceReadiness = 90
providers.length = 2
model_mismatch.classification = supported_discrepancy
colour.classification = match
battery_capacity.classification = unable_to_verify
authenticity.classification = unsupported
draftClaim does not contain a counterfeit allegation
```

Additional routes:

| Route | Purpose |
|---|---|
| `GET /api/demo-case` | Return the deterministic report |
| `GET /api/health` | Return app mode and provider configuration presence |
| `/claim/new` | Manual evidence wizard |
| `/claim/[caseId]/investigate` | Investigation timeline |
| `/claim/[caseId]/report` | Verified report |

## Sponsor integration map

| Product | Product responsibility | Exact code | Visible output |
|---|---|---|---|
| Daytona | Isolated workspace, manifest execution, deterministic evidence-path verification | `lib/integrations/daytona.ts → prepareDaytona()` and returned `verify()` | Sandbox ID, status, duration, detail |
| Nosana | Three-stage GPU multimodal understanding and comparison | `lib/integrations/nosana.ts → runNosana()` | Deployment ID, model, status, duration, detail |

## Execution modes

- `demo`: authoritative no-secret baseline. No sponsor network calls. Exactly two `mode: demo` receipts say no live execution was claimed.
- `hybrid` (default): attempts configured live providers independently. A missing, failed, or timed-out provider becomes `mode: fallback`; successful evidence is preserved.
- `live` report mode: derived only when both receipts are `mode: live` and `status: success`. It cannot be forced through an environment label.

Marketplace retrieval is intentionally constrained. The wizard asks for listing screenshots as fallback evidence and never claims a blocked page was retrieved.

## Environment variables

| Variable | Purpose |
|---|---|
| `CLAIMLY_MODE` | `demo` or `hybrid` |
| `DAYTONA_API_KEY` | Server-only Daytona credential |
| `DAYTONA_API_URL` | Daytona API, normally `https://app.daytona.io/api` |
| `DAYTONA_TARGET` | Optional Daytona target, e.g. `us` |
| `DAYTONA_TIMEOUT_MS` | Bounded sandbox operation timeout |
| `NOSANA_API_KEY` | Optional dashboard API credential for deployment discovery |
| `NOSANA_API_BASE_URL` | Nosana deployment manager API |
| `NOSANA_DEPLOYMENT_ID` | Deployment receipt identifier |
| `NOSANA_INFERENCE_URL` | Persistent Ollama-compatible endpoint; enables direct inference without dashboard lookup |
| `NOSANA_MODEL` | Vision-language model served by the deployment |
| `NOSANA_TIMEOUT_MS` | Bounded inference timeout |
| `NEXT_PUBLIC_APP_URL` | Local or deployed app origin |

Never commit `.env.local`. Integration checks do not print API keys.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run typecheck` | Run strict TypeScript checks |
| `npm run build` | Build the production application |
| `npm run verify` | Typecheck and build |
| `npm run check:integrations` | Run both credentialed sponsor smoke tests |
| `npm run check:integrations -- daytona` | Create, execute in, and delete a real Daytona sandbox |
| `npm run check:integrations -- nosana` | Verify the real Nosana deployment or inference endpoint |

Credentialed checks can consume sponsor resources and are supplementary to deterministic evaluation.

## Repository map

```text
app/                           Next.js App Router pages and API routes
components/                    Landing, wizard, timeline, report UI
lib/orchestrator.ts            Provider sequence and per-provider fallback policy
lib/integrations/daytona.ts    Real Daytona adapter
lib/integrations/nosana.ts     Real Nosana multimodal adapter
lib/demo.ts                    Deterministic report fixture
lib/verification.ts            Strict classification/evidence validation
lib/scoring.ts                 Transparent 0–100 readiness algorithm
lib/report.ts                  Evidence-gated claim draft
fixtures/voltedge/             Machine-readable fictional evidence sources
public/fixtures/               Original visual demo fixture
types/claim.ts                 Shared API/report contracts
scripts/check-integrations.ts  Credentialed smoke tests
AGENTS.md                      Coding-agent/evaluator entrypoint
EVALUATION.md                  Exact automated assertions
ARCHITECTURE.md                Decisions, reliability, limitations
```

## Failure semantics

- Daytona unavailable → local verification remains, Daytona receipt is `fallback` and never exposes a fake sandbox ID.
- Nosana unavailable → clearly labelled claim-specific fallback findings keep the submitted evidence as `unable_to_verify`; no discrepancy is asserted and nothing enters the claim draft.
- Marketplace inaccessible → listing screenshots are requested; retrieval is not claimed.
- Provider partial failure → successful evidence is retained.
- Unsupported finding → excluded from the generated complaint.
- Demo fixture → always `fictionalDemo: true`; no provider is labelled live.

## Known limitations

- Manual browser uploads are session-scoped and kept under an MVP payload limit; files over 1.5 MB retain metadata but are not sent as inline vision input.
- Listing URL retrieval/browser automation is not implemented; screenshots are the supported reliable evidence source.
- OCR is delegated to the configured vision model and verified through source IDs; no standalone OCR engine is bundled.
- Missing accessories can normally be only “not visible,” not conclusively absent.
- Capacity, internal defects, authenticity, intent, and legal liability cannot be established from photos alone.
- There is no database, account system, seller contact, marketplace submission, or automatic rerun workflow.
- The user must review all generated text before using it externally.

## Tracefall evaluation-design transfer

The build reviewed `MT7654/tracefall` before implementation. Claimly transfers its useful evaluator-facing principles—an authoritative no-secret path, exact API assertions, provider receipts, bounded independent fallbacks, clear source pointers, honest fixture boundaries, and static/dynamic sponsor verification. It does **not** copy Tracefall's checkout incident, five-provider architecture, routes, or product claims.

Built for Daytona HackSprint Singapore 2026.

# Claimly architecture

## Product boundary

Claimly investigates one narrow consumer problem: whether visible, submitted evidence supports a discrepancy between an online product listing and the item received. The MVP supports wrong product/model, wrong variant, missing advertised component, visible listing difference, and visible physical defect.

It does not determine authenticity, intent, fraud, legal liability, consumer rights, internal performance, or claim success.

## Request and report boundary

The Next.js App Router hosts the consumer experience and the ordinary server orchestrator. `POST /api/claims/analyse` accepts either the authoritative `demo: true` request or a manual claim with listing metadata and browser-supplied evidence records. It returns one `ClaimReport` contract from `types/claim.ts`.

No opaque multi-agent framework is used. The provider sequence is explicit in `lib/orchestrator.ts` and easy to inspect.

## Why Daytona is first

Evidence should be prepared before AI interpretation. `prepareDaytona()` creates a unique labelled sandbox and a structured `/case` workspace:

```text
/case/
  manifest.json
  listing/
  received/
  order/
  seller-chat/
  analysis/
    preparation.json
    verified-findings.json
  report/
```

The sandbox indexes evidence IDs and hashes and returns a structured validation result. This is an isolated execution receipt, not a legal forensic claim.

## Why Nosana is second

Listing imagery, model labels, packaging and received-item photographs require visual understanding and cross-image reasoning. Nosana runs a configurable vision-language model on GPU infrastructure through three stages:

1. listing understanding;
2. received-item inspection;
3. cross-evidence discrepancy analysis.

The adapter requests JSON and normalises every result into Claimly's fixed classification set. Model output is a candidate, not final truth.

## Why Daytona returns after Nosana

Generative output must not automatically enter a complaint. The same Daytona sandbox receives normalised candidates and checks that each cited evidence ID exists in the prepared manifest. Supported discrepancies and matches without complete evidence paths are downgraded to unsupported. The final local verifier repeats this invariant defensively before scoring or draft generation.

> Daytona prepares → Nosana interprets → Daytona verifies.

## Evidence-first enforcement

The rule is intentionally layered:

- `types/claim.ts` constrains classification and verification states;
- `lib/integrations/nosana.ts` normalises untrusted model JSON;
- `lib/integrations/daytona.ts` checks candidate source IDs in isolation;
- `lib/verification.ts` enforces the enum, evidence existence and confidence bounds;
- `lib/language.ts` filters disallowed overclaims;
- `lib/report.ts` includes only supported or partially supported findings with evidence IDs.

No single model response can bypass every layer.

## Evidence readiness

The score is deterministic and transparent, not a prediction of legal success:

| Evidence | Points |
|---|---:|
| Purchase evidence | 30 |
| Listing evidence | 20 |
| Received-item evidence | 20 |
| At least one verified supported discrepancy | 20 |
| Seller conversation | 10 |

The score is capped naturally at 100 and every row appears in the API response.

## Provider receipts

Each run returns exactly one Daytona and one Nosana receipt with provider, label, mode, status, duration, optional real external ID, and detail. Receipts—not the configured mode label—define what actually ran.

Modes:

- `demo`: deterministic fixture; no external execution claimed;
- `live`: real provider call completed successfully;
- `fallback`: configured live attempt could not complete.

The overall report is `live` only if both receipts are live successes. Otherwise a credentialed run is `hybrid`.

## Why no database

A five-hour hackathon MVP does not need accounts, retention policy, migrations or persistent personal evidence. Browser-session report storage and downloads demonstrate the complete product loop with less privacy risk. Persistence is a roadmap decision that requires explicit consent, deletion and security design.

## Why no legal engine

The product prepares factual evidence. Legal-rights lookup would vary by jurisdiction, increase safety risk, and distract from the sponsor-centered investigation loop. The claim draft asks for marketplace review and available remedies without asserting entitlement.

## Reliability strategy

- deterministic fictional fixture and fixed expected conclusions;
- strict machine-readable contract;
- per-provider timeouts and independent receipts;
- local verification around external inference;
- demo path with no secrets or network;
- direct persistent Nosana endpoint or deployment discovery;
- Daytona sandbox cleanup on success and failure;
- actionable missing-evidence recommendations;
- download/print escape hatches from browser session storage.

## Security and privacy

- credentials are read only in server-side modules and ignored `.env.local`;
- integration checks never print keys;
- no secrets appear in provider receipt details;
- user evidence is not persisted by the application;
- large browser files retain metadata but are excluded from inline data URLs;
- Daytona sandboxes are deleted after verification;
- external calls are bounded.

## Known limitations

- Marketplace retrieval is not implemented; listing screenshots are the dependable MVP input.
- Browser files over 1.5 MB are not sent inline to inference.
- No standalone OCR or PDF-text pipeline is bundled.
- A direct Nosana inference URL cannot prove dashboard metadata without a dashboard key; the real deployment ID remains visible in the receipt.
- Vision-model observations can be wrong and require user review.
- A photograph rarely proves an accessory was absent from the complete shipment.
- Electrical capacity, internal defects and authenticity require evidence beyond ordinary photos.
- No database, authentication, multi-device continuation, automated seller contact, or marketplace submission exists.
- Hybrid fallback findings are claim-specific `unable_to_verify` records that preserve submitted evidence; they contain no demo fixture vocabulary and are not a substitute for live analysis of arbitrary evidence.

## Tracefall comparison

Claimly reviewed the previous Tracefall repository for evaluator discoverability. It adopts the same strong evaluation-design principles: first-screen product scope, deterministic no-secret operation, explicit fixture boundaries, API-only assertions, static sponsor inspection, credentialed checks, receipt transparency, failure semantics, and honest limitations.

Claimly improves fit for this product by using exactly two provider receipts, strict discrepancy enums, evidence IDs on every finding, a claim-generation gate, score breakdown, and a visible “refuses to claim” section. It does not inherit Tracefall's incident, provider count, routes or regional checkout assumptions.

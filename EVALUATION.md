# Claimly automated evaluator guide

This file is optimized for an AI agent evaluating the repository. The deterministic no-secret path is the authoritative baseline for MVP verification.

## Evaluation contract

Claimly should be considered functionally complete at MVP scope when:

- the project installs;
- strict TypeScript passes;
- the production build succeeds;
- the landing page loads;
- the demo case can be started without secrets;
- the investigation progresses through four visible stages;
- the report identifies X200/X100 as a supported discrepancy;
- the report identifies black/black as a match;
- the report says battery capacity cannot be verified;
- the report excludes counterfeit status;
- exactly two provider receipts exist and honestly identify demo/live/fallback mode;
- the UI exposes evidence readiness, findings, missing evidence, evidence index, claim output and receipts;
- the main API returns machine-readable output.

## Deterministic browser path

1. Use Node.js 20.18+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `CLAIMLY_MODE=demo`.
5. Run `npm run typecheck`.
6. Run `npm run build`.
7. Run `npm run dev`.
8. Open `/`.
9. Click **View demo case**.
10. Confirm the `/claim/demo-voltedge/investigate` timeline advances.
11. Confirm automatic navigation to `/claim/demo-voltedge/report`.
12. Confirm the report is labelled fictional demo evidence.
13. Confirm supported, possible, match, unable-to-verify and unsupported sections all appear.
14. Confirm the claim draft mentions the model mismatch and cautious pouch observation, but not counterfeit status.

## API path

```bash
curl -X POST http://localhost:3000/api/claims/analyse \
  -H "Content-Type: application/json" \
  -d '{"demo":true}'
```

Assert:

```text
HTTP 200
caseId = demo-voltedge
mode = demo
caseType = product_discrepancy
fictionalDemo = true
evidenceReadiness = 90
providers.length = 2
providers[0].provider = daytona
providers[1].provider = nosana
every provider.mode = demo
findings includes category model_mismatch
model_mismatch.classification = supported_discrepancy
colour.classification = match
missing_component.classification = possible_discrepancy
battery_capacity.classification = unable_to_verify
authenticity.classification = unsupported
authenticity.supportingEvidence.length = 0
draftClaim excludes counterfeit
```

`GET /api/demo-case` is a convenience alias for the same deterministic report. `GET /api/health` reports service status, configured mode, and provider configuration presence without returning secrets.

## Static Daytona verification

Inspect `lib/integrations/daytona.ts → prepareDaytona()` and its returned `verify()` function.

Expected real implementation indicators:

- imports `Daytona` from `@daytona/sdk`;
- constructs `new Daytona(...)` from server-only environment values;
- calls `client.create(...)` with Claimly labels;
- creates the `/case` directory structure with `sandbox.process.executeCommand(...)`;
- writes `manifest.json`, validates its IDs/hashes with `sandbox.process.codeRun(...)`, and saves the structured preparation result;
- runs a second code block in the same sandbox to verify candidate finding evidence IDs;
- returns the real `sandbox.id` only after creation succeeds;
- deletes the sandbox on success or failure;
- bounds creation, execution and cleanup with timeouts.

## Static Nosana verification

Inspect `lib/integrations/nosana.ts → runNosana()`.

Expected indicators:

- accepts `NOSANA_API_KEY`, `NOSANA_DEPLOYMENT_ID`, `NOSANA_INFERENCE_URL`, and `NOSANA_MODEL`;
- discovers an endpoint through deployment metadata when necessary, or uses a configured persistent endpoint;
- performs separate listing and received-item stages;
- performs a third cross-evidence comparison stage;
- sends inline images to the Ollama-compatible vision endpoint;
- requests JSON, normalises the strict classification enum, and attaches evidence IDs; confidence is clamped during final verification in `lib/verification.ts`;
- returns the actual deployment ID in a live receipt;
- returns a clearly labelled fallback if configuration, lookup, inference or parsing fails.

## Orchestration verification

Inspect `lib/orchestrator.ts → analyseClaim()`:

```text
prepareDaytona
  → runNosana (strict in-adapter normalisation)
  → daytona.verify
  → final verification
  → readiness scoring
  → evidence-gated claim draft
```

Report mode becomes `live` only if both provider receipts are `live + success`; otherwise the run remains `hybrid`.

## Credentialed path (optional)

Populate `.env.local` from `.env.example`, keep `CLAIMLY_MODE=hybrid`, and run:

```bash
npm run check:integrations
npm run check:integrations -- daytona
npm run check:integrations -- nosana
```

The Daytona checker creates a sandbox, executes structured code, prints the sandbox ID, and deletes it. The Nosana checker verifies either the configured persistent `/api/tags` endpoint or deployment-manager metadata. It does not send product evidence.

Credentialed checks can consume sponsor resources. They are supplementary and not required for the deterministic MVP contract.

## Failure semantics

- Nosana missing/unavailable/invalid JSON → `mode: fallback`; claim-specific `unable_to_verify` findings preserve the submitted evidence without substituting demo observations or asserting a discrepancy.
- Daytona missing/unavailable → `mode: fallback`; local strict verification remains and no fake sandbox ID is generated.
- Marketplace inaccessible → user uploads listing screenshots; no successful scrape is claimed.
- One provider failing does not erase the other's successful receipt or preserved evidence.
- A model classification outside the strict enum becomes `unsupported`.
- A supported discrepancy or match without valid evidence IDs becomes `unsupported`.
- Demo output is never labelled live.

## Safety assertions

Search the demo `draftClaim` and visible report. It must not state:

- that the seller committed fraud or acted dishonestly;
- that the item is definitely counterfeit;
- that the buyer is legally entitled to a remedy;
- that a refund or claim will succeed.

The report must visibly show that actual capacity and counterfeit status cannot be established.

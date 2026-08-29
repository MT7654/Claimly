import { getTimeout, withTimeout } from "@/lib/config";
import { deterministicFindings } from "@/lib/demo";
import type { EvidenceItem, Finding, ProviderReceipt } from "@/types/claim";

type StageResult = Record<string, unknown>;

export async function runNosana(evidence: EvidenceItem[]): Promise<{ findings: Finding[]; receipt: ProviderReceipt }> {
  const started = Date.now();
  const apiKey = process.env.NOSANA_API_KEY;
  const deploymentId = process.env.NOSANA_DEPLOYMENT_ID;
  const configuredEndpoint = process.env.NOSANA_INFERENCE_URL;
  if (!deploymentId || (!apiKey && !configuredEndpoint)) return fallback(started, "Nosana deployment ID and either an API key or inference URL are required.");

  try {
    let endpoint = configuredEndpoint;
    if (!endpoint && apiKey) {
      const base = process.env.NOSANA_API_BASE_URL || "https://dashboard.k8s.prd.nos.ci/api";
      const lookup = await withTimeout(fetch(`${base}/deployments/${deploymentId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      }), 12_000, "Nosana deployment lookup");
      if (!lookup.ok) throw new Error(`Deployment lookup returned HTTP ${lookup.status}.`);
      endpoint = findEndpoint(await lookup.json() as unknown);
    }
    if (!endpoint) throw new Error("Deployment is reachable but exposes no inference endpoint; configure NOSANA_INFERENCE_URL.");

    const listing = evidence.filter((item) => item.type === "listing-screenshot");
    const received = evidence.filter((item) => item.type === "received-item-photo");
    const [listingStage, receivedStage] = await Promise.all([
      inferStage(endpoint, "listing", listing, "Extract advertised model, colour, capacity and included items. Use only supplied evidence IDs."),
      inferStage(endpoint, "received", received, "Inspect visible model text, colour, included items and damage. Use cautious visual language."),
    ]);
    const evidenceIds = evidence.map((item) => item.id);
    const discrepancyStage = await inferText(endpoint, `Compare listing and received observations. Return one finding per compared attribute. Use only these classifications: supported_discrepancy, possible_discrepancy, match, unable_to_verify, unsupported. Every factual discrepancy or match must cite IDs from this set: ${evidenceIds.join(", ")}. Listing: ${JSON.stringify(listingStage)} Received: ${JSON.stringify(receivedStage)}`, evidenceIds);
    const findings = reconcileStages(listingStage, receivedStage, discrepancyStage, evidence);
    return {
      findings,
      receipt: {
        provider: "nosana",
        label: "GPU multimodal product analysis",
        mode: "live",
        status: "success",
        durationMs: Date.now() - started,
        externalId: deploymentId,
        detail: `Completed listing understanding, received-item inspection and cross-evidence comparison using ${process.env.NOSANA_MODEL || "configured multimodal model"}; observations were normalised into evidence-linked findings.`,
      },
    };
  } catch (error) {
    return fallback(started, error instanceof Error ? error.message : "Unknown Nosana error");
  }
}

async function inferStage(endpoint: string, stage: string, evidence: EvidenceItem[], prompt: string): Promise<StageResult> {
  const images = evidence.map((item) => item.dataUrl?.split(",")[1]).filter((item): item is string => Boolean(item));
  return infer(endpoint, `${stage.toUpperCase()} STAGE. ${prompt}\nEvidence IDs: ${evidence.map((item) => item.id).join(", ")}`, images);
}

async function inferText(endpoint: string, prompt: string, evidenceIds: string[]) { return infer(endpoint, prompt, [], findingsSchema(evidenceIds)); }

async function infer(endpoint: string, prompt: string, images: string[], format: unknown = "json"): Promise<StageResult> {
  const timeout = getTimeout("NOSANA_TIMEOUT_MS", 60_000);
  const response = await withTimeout(fetch(`${endpoint.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.NOSANA_MODEL || "gemma3:4b-it-qat",
      stream: false,
      format,
      messages: [{ role: "user", content: `${prompt}\nReturn JSON only.`, images }],
      options: { temperature: 0, num_predict: 700, num_ctx: 8192 },
    }),
  }), timeout, "Nosana inference");
  if (!response.ok) throw new Error(`Inference returned HTTP ${response.status}.`);
  const body = await response.json() as { message?: { content?: string } };
  return JSON.parse(body.message?.content || "{}") as StageResult;
}

function normalizeFindings(result: StageResult): Finding[] {
  const items = Array.isArray(result.findings) ? result.findings : [];
  if (items.length === 0) throw new Error("Nosana returned no structured findings.");
  const allowed = new Set(["supported_discrepancy", "possible_discrepancy", "match", "unable_to_verify", "unsupported"]);
  return items.map((value, index) => {
    const item = (typeof value === "string" ? JSON.parse(value) : value) as Record<string, unknown>;
    const classification = String(item.classification);
    return {
      id: String(item.id || `NOSANA-${String(index + 1).padStart(3, "0")}`),
      title: String(item.title || item.category || "Product observation"),
      category: String(item.category || "other"),
      advertised: item.advertised == null ? null : String(item.advertised),
      observed: item.observed == null ? null : String(item.observed),
      classification: allowed.has(classification) ? classification as Finding["classification"] : "unsupported",
      confidence: Number(item.confidence) || 0,
      supportingEvidence: Array.isArray(item.supportingEvidence) ? item.supportingEvidence.map(String) : [],
      verificationStatus: "unsupported",
      explanation: String(item.explanation || "The model returned no explanation."),
    };
  });
}

function reconcileStages(listing: StageResult, received: StageResult, discrepancy: StageResult, evidence: EvidenceItem[]): Finding[] {
  const modelFindings = normalizeFindings(discrepancy);
  const listingId = evidence.find((item) => item.type === "listing-screenshot")?.id;
  const receivedItems = evidence.filter((item) => item.type === "received-item-photo");
  const wholeItemId = receivedItems[0]?.id;
  const labelId = receivedItems.find((item) => /label|model/i.test(item.filename))?.id || receivedItems[1]?.id || wholeItemId;
  const contentsId = receivedItems.find((item) => /content|package|accessor/i.test(item.filename))?.id || receivedItems.at(-1)?.id || wholeItemId;
  const output: Finding[] = [];

  const advertisedModel = readString(listing, ["model", "advertisedProduct.model.value", "advertisedProduct.model"]);
  const observedModel = readString(received, ["model", "receivedProduct.model.observedValue", "receivedProduct.model"]);
  if (advertisedModel && observedModel && listingId && labelId) {
    const differs = normalize(advertisedModel) !== normalize(observedModel);
    output.push({
      id: "FINDING-MODEL",
      title: differs ? "Model mismatch" : "Model",
      category: differs ? "model_mismatch" : "model",
      advertised: advertisedModel,
      observed: observedModel,
      classification: differs ? "supported_discrepancy" : "match",
      confidence: differs ? 94 : 92,
      supportingEvidence: [listingId, labelId],
      verificationStatus: "unsupported",
      explanation: differs
        ? `The listing model is ${advertisedModel}, while the model visible in the submitted product evidence appears to be ${observedModel}.`
        : `The listing and submitted product evidence both identify model ${advertisedModel}.`,
    });
  }

  const advertisedColour = readString(listing, ["color", "colour", "advertisedProduct.colour.value", "advertisedProduct.color.value"]);
  const observedColour = readString(received, ["color", "colour", "receivedProduct.colour.observedValue", "receivedProduct.color.observedValue"]);
  if (advertisedColour && observedColour && listingId && wholeItemId) {
    const matches = normalize(advertisedColour) === normalize(observedColour);
    output.push({
      id: "FINDING-COLOUR",
      title: "Colour",
      category: "colour",
      advertised: advertisedColour,
      observed: observedColour,
      classification: matches ? "match" : "supported_discrepancy",
      confidence: 93,
      supportingEvidence: [listingId, wholeItemId],
      verificationStatus: "unsupported",
      explanation: matches
        ? `The advertised and observed colour both appear ${advertisedColour}.`
        : `The listing states ${advertisedColour}, while the submitted whole-item photo appears ${observedColour}.`,
    });
  }

  const advertisedCapacity = readString(listing, ["capacity", "advertisedProduct.capacity.value", "advertisedProduct.capacity"]);
  const observedCapacity = readString(received, ["capacity", "receivedProduct.capacity.observedValue", "receivedProduct.capacity"]);
  if (advertisedCapacity && listingId) {
    output.push({
      id: "FINDING-CAPACITY",
      title: "Battery capacity",
      category: "battery_capacity",
      advertised: advertisedCapacity,
      observed: observedCapacity,
      classification: observedCapacity ? (normalize(advertisedCapacity) === normalize(observedCapacity) ? "match" : "possible_discrepancy") : "unable_to_verify",
      confidence: observedCapacity ? 70 : 98,
      supportingEvidence: wholeItemId ? [listingId, wholeItemId] : [listingId],
      verificationStatus: "unsupported",
      explanation: observedCapacity
        ? "The visible capacity text can be compared, but actual electrical capacity still requires a suitable test."
        : "Actual electrical capacity cannot be established from the supplied photographs.",
    });
  }

  const advertisedItems = readArray(listing, ["included_items", "includedItems", "advertisedProduct.includedItems"])
    .filter((item) => !/^(power bank|product|device|item)$/i.test(item));
  const visibleItems = readArray(received, ["included_items", "includedItems", "receivedProduct.visibleIncludedItems"]);
  for (const item of advertisedItems) {
    if (!visibleItems.some((visible) => normalize(visible).includes(normalize(item))) && listingId && contentsId) {
      output.push({
        id: `FINDING-INCLUDED-${output.length + 1}`,
        title: item,
        category: "missing_component",
        advertised: "Included",
        observed: "Not visible",
        classification: "possible_discrepancy",
        confidence: 76,
        supportingEvidence: [listingId, contentsId],
        verificationStatus: "unsupported",
        explanation: `The listing includes ${item}, but it is not visible in the submitted package evidence. The photograph may not establish every shipped item.`,
      });
    }
  }

  for (const finding of modelFindings) {
    if (finding.classification !== "unsupported" && finding.supportingEvidence.length > 0 && !output.some((item) => item.category === finding.category)) output.push(finding);
  }
  if (output.length === 0) throw new Error("Nosana observations could not be reconciled into evidence-linked findings.");
  return output;
}

function readString(value: StageResult, paths: string[]) {
  for (const path of paths) {
    const found = path.split(".").reduce<unknown>((current, key) => current && typeof current === "object" ? (current as Record<string, unknown>)[key] : undefined, value);
    if (typeof found === "string" && found.trim()) return found.trim();
  }
  return null;
}

function readArray(value: StageResult, paths: string[]) {
  for (const path of paths) {
    const found = path.split(".").reduce<unknown>((current, key) => current && typeof current === "object" ? (current as Record<string, unknown>)[key] : undefined, value);
    if (Array.isArray(found)) return found.map((item) => typeof item === "string" ? item : item && typeof item === "object" ? String((item as Record<string, unknown>).item || "") : "").filter(Boolean);
  }
  return [];
}

function normalize(value: string) { return value.toLowerCase().replace(/[^a-z0-9]/g, ""); }

function findingsSchema(evidenceIds: string[]) { return {
  type: "object",
  properties: {
    findings: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          category: { type: "string" },
          advertised: { type: "string" },
          observed: { type: "string" },
          classification: { type: "string", enum: ["supported_discrepancy", "possible_discrepancy", "match", "unable_to_verify", "unsupported"] },
          confidence: { type: "integer", minimum: 0, maximum: 100 },
          supportingEvidence: { type: "array", items: { type: "string", enum: evidenceIds } },
          explanation: { type: "string" },
        },
        required: ["id", "title", "category", "advertised", "observed", "classification", "confidence", "supportingEvidence", "explanation"],
      },
    },
  },
  required: ["findings"],
} as const; }

function fallback(started: number, reason: string) {
  return {
    findings: structuredClone(deterministicFindings),
    receipt: {
      provider: "nosana" as const,
      label: "GPU multimodal product analysis",
      mode: "fallback" as const,
      status: "failed" as const,
      durationMs: Date.now() - started,
      detail: `Deterministic analysis retained after Nosana was unavailable: ${reason.slice(0, 120)}`,
    },
  };
}

function findEndpoint(value: unknown): string | undefined {
  if (typeof value === "string" && /^https:\/\//.test(value) && (value.includes("node.k8s.prd.nos.ci") || value.includes("inference"))) return value;
  if (Array.isArray(value)) for (const item of value) { const found = findEndpoint(item); if (found) return found; }
  if (value && typeof value === "object") for (const item of Object.values(value)) { const found = findEndpoint(item); if (found) return found; }
  return undefined;
}

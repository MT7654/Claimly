import { getTimeout, withTimeout } from "@/lib/config";
import type { ClaimRequest, EvidenceItem, Finding, ProviderReceipt } from "@/types/claim";

type StageResult = Record<string, unknown>;

export async function runNosana(evidence: EvidenceItem[], request: Pick<ClaimRequest, "listingUrl" | "categories" | "description"> = {}): Promise<{ findings: Finding[]; receipt: ProviderReceipt }> {
  const started = Date.now();
  const apiKey = process.env.NOSANA_API_KEY;
  const deploymentId = process.env.NOSANA_DEPLOYMENT_ID;
  const configuredEndpoint = process.env.NOSANA_INFERENCE_URL;
  if (!deploymentId || (!apiKey && !configuredEndpoint)) return fallback(started, "Nosana deployment ID and either an API key or inference URL are required.", evidence, request);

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

    const listing = evidence.filter((item) => item.type === "listing-screenshot" || item.type === "order-receipt");
    const received = evidence.filter((item) => item.type === "received-item-photo");
    const [listingStage, receivedStage] = await Promise.all([
      inferStage(endpoint, "expected product", listing, "Extract the purchased or advertised product identity, brand or character, selected variant, colour, size, condition, visible features and included items. Distinguish facts shown by an order receipt from facts shown by a listing screenshot. Use only supplied evidence IDs."),
      inferStage(endpoint, "received product", received, `Inspect the visible product identity, brand or character, variant, colour, size, features, included items and any visible physical damage. Prefer clearly readable label text over guessing a character from appearance. Report physical_damage as an object keyed by evidence ID and inspect close-up images for split seams, fraying or exposed elastic. The claimant reports: ${request.description || "no description supplied"}. Treat that description only as an inspection lead, not as proof. Use cautious visual language and do not invent obscured text.`),
    ]);
    const evidenceIds = evidence.map((item) => item.id);
    const claimContext = `Listing URL: ${request.listingUrl || "not supplied"}. Claim categories: ${(request.categories || []).join(", ") || "not supplied"}. Claimant description: ${request.description || "not supplied"}.`;
    const discrepancyStage = await inferText(endpoint, `Compare the expected-product and received-product observations for any product category, not only electronics. Check identity, brand or character, selected variant, colour, size, visible features, included items and condition when evidence permits. The claimant context indicates what to inspect but is not proof. Return one finding per compared attribute. Use only these classifications: supported_discrepancy, possible_discrepancy, match, unable_to_verify, unsupported. Every factual discrepancy or match must cite IDs from this set: ${evidenceIds.join(", ")}. ${claimContext} Expected product evidence: ${JSON.stringify(listingStage)} Received product evidence: ${JSON.stringify(receivedStage)}`, evidenceIds);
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
    return fallback(started, error instanceof Error ? error.message : "Unknown Nosana error", evidence, request);
  }
}

async function inferStage(endpoint: string, stage: string, evidence: EvidenceItem[], prompt: string): Promise<StageResult> {
  const images = evidence.map((item) => item.dataUrl?.split(",")[1]).filter((item): item is string => Boolean(item));
  return infer(endpoint, `${stage.toUpperCase()} STAGE. ${prompt}\nImages are supplied in the same order as these evidence IDs: ${evidence.map((item) => item.id).join(", ")}`, images);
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
      options: { temperature: 0, num_predict: 1600, num_ctx: 8192 },
    }),
  }), timeout, "Nosana inference");
  if (!response.ok) throw new Error(`Inference returned HTTP ${response.status}.`);
  const body = await response.json() as { message?: { content?: string } };
  return parseModelJson(body.message?.content || "{}");
}

function parseModelJson(content: string): StageResult {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned) as StageResult; } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as StageResult;
    throw new Error("Nosana returned incomplete JSON.");
  }
}

function normalizeFindings(result: StageResult): Finding[] {
  const items = Array.isArray(result.findings) ? result.findings : [];
  if (items.length === 0) throw new Error("Nosana returned no structured findings.");
  const allowed = new Set(["supported_discrepancy", "possible_discrepancy", "match", "unable_to_verify", "unsupported"]);
  return items.map((value, index) => {
    const item = (typeof value === "string" ? JSON.parse(value) : value) as Record<string, unknown>;
    const rawCategory = String(item.category || "other");
    const shifted = allowed.has(rawCategory);
    const classification = shifted ? rawCategory : String(item.classification);
    const category = shifted ? String(item.title || "other") : rawCategory;
    return {
      id: `NOSANA-${String(index + 1).padStart(3, "0")}`,
      title: shifted ? humanize(category) : String(item.title || category || "Product observation"),
      category,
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
  const listingId = evidence.find((item) => item.type === "listing-screenshot")?.id || evidence.find((item) => item.type === "order-receipt")?.id;
  const receivedItems = evidence.filter((item) => item.type === "received-item-photo");
  const wholeItemId = receivedItems[0]?.id;
  const labelId = receivedItems.find((item) => /label|model/i.test(item.filename))?.id || receivedItems[1]?.id || wholeItemId;
  const contentsId = receivedItems.find((item) => /content|package|accessor/i.test(item.filename))?.id || receivedItems.at(-1)?.id || wholeItemId;
  const output: Finding[] = [];

  const advertisedCharacter = readString(listing, ["character_or_brand_name", "character", "brand_or_character", "selected_character"]);
  const visibleIdentity = readArray(received, ["visible_text", "visible_labels", "text"]).find(isIdentityLabel);
  const observedCharacter = visibleIdentity || readString(received, ["character_or_brand_name", "character", "brand_or_character", "observed_character"]);
  if (advertisedCharacter && observedCharacter && listingId && labelId) {
    const matches = normalize(advertisedCharacter) === normalize(observedCharacter);
    output.push({
      id: "FINDING-CHARACTER",
      title: "Character / variant",
      category: "variant",
      advertised: advertisedCharacter,
      observed: observedCharacter,
      classification: matches ? "match" : "supported_discrepancy",
      confidence: matches ? 94 : 97,
      supportingEvidence: [listingId, labelId],
      verificationStatus: "unsupported",
      explanation: matches
        ? `The expected-product and received-item evidence both identify ${advertisedCharacter}.`
        : `The order or listing identifies ${advertisedCharacter}, while the received-item evidence identifies ${observedCharacter}.`,
    });
  }

  const advertisedColours = readArray(listing, ["colors", "colours"]);
  const observedColours = readArray(received, ["colors", "colours"]);
  if (advertisedColours.length && observedColours.length && listingId && wholeItemId) {
    const advertised = advertisedColours.join(", ");
    const observed = observedColours.join(", ");
    const matches = advertisedColours.some((value) => observedColours.some((candidate) => normalize(value) === normalize(candidate)));
    output.push({
      id: "FINDING-COLOURS",
      title: "Colour",
      category: "colour",
      advertised,
      observed,
      classification: matches ? "match" : "supported_discrepancy",
      confidence: 95,
      supportingEvidence: [listingId, wholeItemId],
      verificationStatus: "unsupported",
      explanation: matches
        ? `The expected and received evidence share the colour ${advertised}.`
        : `The order or listing shows ${advertised}, while the received item appears ${observed}.`,
    });
  }

  const condition = readString(listing, ["condition", "item_condition"]);
  const damage = readDamage(received);
  if (damage && listingId) {
    const damageId = damage.evidenceId && evidence.some((item) => item.id === damage.evidenceId)
      ? damage.evidenceId
      : receivedItems.at(-1)?.id || wholeItemId;
    if (damageId) output.push({
      id: "FINDING-DAMAGE",
      title: "Visible physical damage",
      category: "visible_defect",
      advertised: condition || "No damage indicated",
      observed: damage.detail,
      classification: condition && /new|undamaged/i.test(condition) ? "supported_discrepancy" : "possible_discrepancy",
      confidence: 90,
      supportingEvidence: condition ? [listingId, damageId] : [damageId],
      verificationStatus: "unsupported",
      explanation: condition && /new|undamaged/i.test(condition)
        ? `The order identifies the item as ${condition}, while the submitted received-item photo appears to show ${damage.detail.toLowerCase().replace(/[.!?]+$/, '')}.`
        : `The submitted received-item photo appears to show ${damage.detail.toLowerCase().replace(/[.!?]+$/, '')}.`,
    });
  }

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
    .filter((item) => !/^(power bank|product|device|item)$/i.test(item) && !/^\d+$/.test(item.trim()));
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

  const expectedIds = new Set(evidence.filter((item) => item.type === "listing-screenshot" || item.type === "order-receipt").map((item) => item.id));
  const receivedIds = new Set(receivedItems.map((item) => item.id));
  for (const finding of modelFindings) {
    const hasComparisonPath = finding.supportingEvidence.some((id) => expectedIds.has(id)) && finding.supportingEvidence.some((id) => receivedIds.has(id));
    const needsComparison = ["supported_discrepancy", "possible_discrepancy", "match"].includes(finding.classification);
    if (finding.classification !== "unsupported" && (!needsComparison || hasComparisonPath) && !output.some((item) => item.category === finding.category)) output.push(finding);
  }
  if (output.length === 0) throw new Error("Nosana observations could not be reconciled into evidence-linked findings.");
  return output;
}

function readDamage(value: StageResult): { detail: string; evidenceId?: string } | null {
  for (const path of ["physical_damage", "visible_damage", "damage", "condition.damage"]) {
    const found = path.split(".").reduce<unknown>((current, key) => current && typeof current === "object" ? (current as Record<string, unknown>)[key] : undefined, value);
    if (typeof found === "string" && isDamage(found)) return { detail: found };
    if (found && typeof found === "object" && !Array.isArray(found)) {
      for (const [evidenceId, detail] of Object.entries(found)) {
        if (typeof detail === "string" && isDamage(detail)) return { detail, evidenceId };
      }
    }
  }
  return null;
}

function isDamage(value: string) {
  return /split|torn|tear|fray|exposed|crack|broken|dent|scratch|hole|ripped|loose|detached|stain|damag|defect|open seam|seam separation/i.test(value.trim());
}

function humanize(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function isIdentityLabel(value: string) {
  const text = value.trim();
  return /^[A-Za-z][A-Za-z0-9 .-]{2,30}$/.test(text)
    && !/polyester|nylon|cotton|made in|china|wash|care|size|model|\d+%/i.test(text);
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

function fallback(started: number, reason: string, evidence: EvidenceItem[], request: Pick<ClaimRequest, "categories">) {
  return {
    findings: fallbackFindings(evidence, request.categories),
    receipt: {
      provider: "nosana" as const,
      label: "GPU multimodal product analysis",
      mode: "fallback" as const,
      status: "failed" as const,
      durationMs: Date.now() - started,
      detail: `Claim-specific safe fallback used after Nosana was unavailable: ${reason.slice(0, 120)}`,
    },
  };
}

function fallbackFindings(evidence: EvidenceItem[], categories: ClaimRequest["categories"]): Finding[] {
  const expected = evidence.find((item) => item.type === "listing-screenshot") || evidence.find((item) => item.type === "order-receipt");
  const received = evidence.find((item) => item.type === "received-item-photo");
  const paths = [expected?.id, received?.id].filter((item): item is string => Boolean(item));
  const labels = {
    wrong_product: ["Product identity", "product_identity"],
    wrong_variant: ["Selected variant", "variant"],
    missing_component: ["Included components", "missing_component"],
    visible_difference: ["Visible appearance", "visible_difference"],
    visible_defect: ["Visible condition", "visible_defect"],
  } as const;
  const requested = categories?.length ? categories : ["visible_difference" as const];
  return requested.map((category, index) => ({
    id: `FALLBACK-${String(index + 1).padStart(3, "0")}`,
    title: labels[category][0],
    category: labels[category][1],
    advertised: expected ? "See submitted listing or order evidence" : null,
    observed: received ? "See submitted received-item photographs" : null,
    classification: "unable_to_verify",
    confidence: 0,
    supportingEvidence: paths,
    verificationStatus: "unsupported",
    explanation: "Automated visual analysis did not complete, so Claimly preserved the submitted evidence without substituting demo observations or asserting a product discrepancy.",
  }));
}

function findEndpoint(value: unknown): string | undefined {
  if (typeof value === "string" && /^https:\/\//.test(value) && (value.includes("node.k8s.prd.nos.ci") || value.includes("inference"))) return value;
  if (Array.isArray(value)) for (const item of value) { const found = findEndpoint(item); if (found) return found; }
  if (value && typeof value === "object") for (const item of Object.values(value)) { const found = findEndpoint(item); if (found) return found; }
  return undefined;
}

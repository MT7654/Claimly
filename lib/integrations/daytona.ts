import { Daytona } from "@daytona/sdk";
import { getTimeout, withTimeout } from "@/lib/config";
import type { EvidenceItem, Finding, ProviderReceipt } from "@/types/claim";

type Sandbox = Awaited<ReturnType<Daytona["create"]>>;

export type DaytonaInvestigation = {
  live: boolean;
  sandboxId?: string;
  prepareDetail: string;
  verify: (findings: Finding[]) => Promise<{ findings: Finding[]; receipt: ProviderReceipt }>;
};

export async function prepareDaytona(caseId: string, listingUrl: string, evidence: EvidenceItem[]): Promise<DaytonaInvestigation> {
  const started = Date.now();
  if (!process.env.DAYTONA_API_KEY) return fallbackHandle(started, "Daytona credentials are not configured.");

  const client = new Daytona({
    apiKey: process.env.DAYTONA_API_KEY,
    apiUrl: process.env.DAYTONA_API_URL,
    target: process.env.DAYTONA_TARGET,
  });
  let sandbox: Sandbox | undefined;
  const timeout = getTimeout("DAYTONA_TIMEOUT_MS", 30_000);

  try {
    sandbox = await withTimeout(
      client.create({ language: "typescript", labels: { project: "claimly", caseId, role: "evidence-investigator" } }),
      timeout,
      "Daytona sandbox creation",
    );

    const manifest = { caseId, createdAt: new Date().toISOString(), listingUrl, evidence: evidence.map(({ id, type, filename, sha256 }) => ({ id, type, filename, sha256 })) };
    await withTimeout(
      sandbox.process.executeCommand("mkdir -p /case/listing /case/received /case/order /case/seller-chat /case/analysis /case/report"),
      timeout,
      "Daytona workspace setup",
    );
    const manifestBase64 = Buffer.from(JSON.stringify(manifest, null, 2)).toString("base64");
    await withTimeout(
      sandbox.process.executeCommand(`printf %s ${manifestBase64} | base64 -d > /case/manifest.json`),
      timeout,
      "Daytona manifest write",
    );
    const prepareCode = `
      const manifest = ${JSON.stringify(manifest)};
      const result = {
        caseId: manifest.caseId,
        evidenceCount: manifest.evidence.length,
        idsUnique: new Set(manifest.evidence.map((item) => item.id)).size === manifest.evidence.length,
        hashesPresent: manifest.evidence.every((item) => typeof item.sha256 === "string" && item.sha256.length > 0)
      };
      console.log(JSON.stringify(result));
    `;
    const response = await withTimeout(sandbox.process.codeRun(prepareCode, undefined, Math.ceil(timeout / 1000)), timeout, "Daytona evidence preparation");
    const preparation = parseLine(response.result);
    if (!preparation || preparation.idsUnique !== true) throw new Error("Daytona preparation did not return a valid evidence manifest result.");
    const preparationBase64 = Buffer.from(JSON.stringify(preparation, null, 2)).toString("base64");
    await withTimeout(sandbox.process.executeCommand(`printf %s ${preparationBase64} | base64 -d > /case/analysis/preparation.json`), timeout, "Daytona preparation write");

    const activeSandbox = sandbox;
    return {
      live: true,
      sandboxId: activeSandbox.id,
      prepareDetail: `Created /case workspace and indexed ${evidence.length} evidence files.`,
      verify: async (findings) => {
        try {
          const code = verificationCode(findings, evidence);
          const result = await withTimeout(activeSandbox.process.codeRun(code, undefined, Math.ceil(timeout / 1000)), timeout, "Daytona verification");
          const parsed = parseLine(result.result) as { findings?: Finding[] } | undefined;
          if (!parsed?.findings) throw new Error("Daytona verification returned no structured findings.");
          const verificationBase64 = Buffer.from(JSON.stringify(parsed, null, 2)).toString("base64");
          await withTimeout(activeSandbox.process.executeCommand(`printf %s ${verificationBase64} | base64 -d > /case/analysis/verified-findings.json`), timeout, "Daytona verification write");
          return {
            findings: parsed.findings,
            receipt: {
              provider: "daytona",
              label: "Isolated evidence investigation",
              mode: "live",
              status: "success",
              durationMs: Date.now() - started,
              externalId: activeSandbox.id,
              detail: `Created an isolated case workspace, indexed ${evidence.length} evidence records and verified ${parsed.findings.length} candidate findings.`,
            },
          };
        } catch (error) {
          return { findings, receipt: failureReceipt(started, "partial", activeSandbox.id, message(error)) };
        } finally {
          try { await withTimeout(client.delete(activeSandbox), 5_000, "Daytona cleanup"); } catch { /* cleanup is best effort */ }
        }
      },
    };
  } catch (error) {
    if (sandbox) try { await withTimeout(client.delete(sandbox), 5_000, "Daytona cleanup"); } catch { /* best effort */ }
    return fallbackHandle(started, message(error));
  }
}

function verificationCode(findings: Finding[], evidence: EvidenceItem[]) {
  return `
    const findings = ${JSON.stringify(findings)};
    const evidenceIds = new Set(${JSON.stringify(evidence.map((item) => item.id))});
    const listingIds = new Set(${JSON.stringify(evidence.filter((item) => item.type === "listing-screenshot" || item.type === "order-receipt").map((item) => item.id))});
    const receivedIds = new Set(${JSON.stringify(evidence.filter((item) => item.type === "received-item-photo").map((item) => item.id))});
    const verified = findings.map((finding) => {
      const pathExists = finding.supportingEvidence.length > 0 && finding.supportingEvidence.every((id) => evidenceIds.has(id));
      const comparisonPath = pathExists && finding.supportingEvidence.some((id) => listingIds.has(id)) && finding.supportingEvidence.some((id) => receivedIds.has(id));
      const needsPath = ["supported_discrepancy", "match"].includes(finding.classification);
      if (needsPath && !comparisonPath) return { ...finding, classification: "unsupported", verificationStatus: "unsupported" };
      if (needsPath && comparisonPath) return { ...finding, verificationStatus: "supported" };
      if (finding.classification === "possible_discrepancy" && comparisonPath) return { ...finding, verificationStatus: "partially_supported" };
      return { ...finding, verificationStatus: "unsupported" };
    });
    const output = { findings: verified, checkedAt: new Date().toISOString(), rule: "no evidence path, no claim" };
    console.log(JSON.stringify(output));
  `;
}

function fallbackHandle(started: number, reason: string): DaytonaInvestigation {
  return {
    live: false,
    prepareDetail: reason,
    verify: async (findings) => ({ findings, receipt: failureReceipt(started, "failed", undefined, reason) }),
  };
}

function failureReceipt(started: number, status: "partial" | "failed", externalId: string | undefined, reason: string): ProviderReceipt {
  return {
    provider: "daytona",
    label: "Isolated evidence investigation",
    mode: "fallback",
    status,
    durationMs: Date.now() - started,
    externalId,
    detail: `Local verification retained after Daytona was unavailable: ${reason.slice(0, 120)}`,
  };
}

function parseLine(value: string): Record<string, unknown> | undefined {
  const line = value.split(/\r?\n/).find((item) => item.trim().startsWith("{"));
  if (!line) return undefined;
  return JSON.parse(line) as Record<string, unknown>;
}

function message(error: unknown) { return error instanceof Error ? error.message : "Unknown Daytona error"; }

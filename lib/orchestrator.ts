import { getClaimlyMode } from "@/lib/config";
import { demoReportBase } from "@/lib/demo";
import { normalizeUploadedEvidence } from "@/lib/evidence";
import { prepareDaytona } from "@/lib/integrations/daytona";
import { runNosana } from "@/lib/integrations/nosana";
import { createDraftClaim } from "@/lib/report";
import { scoreReadiness } from "@/lib/scoring";
import { verifyFindings } from "@/lib/verification";
import type { ClaimReport, ClaimRequest, ProviderReceipt } from "@/types/claim";

export async function analyseClaim(request: ClaimRequest = {}): Promise<ClaimReport> {
  const configuredMode = getClaimlyMode();
  const isDemo = request.demo === true || configuredMode === "demo";
  const report = demoReportBase();

  if (isDemo) {
    report.providers = demoReceipts();
    report.findings = verifyFindings(report.findings, report.evidence);
    finish(report);
    return report;
  }

  const uploaded = normalizeUploadedEvidence(request.evidence);
  report.caseId = `CLM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  report.createdAt = new Date().toISOString();
  report.fictionalDemo = false;
  report.mode = "hybrid";
  report.listingUrl = request.listingUrl || "Not supplied";
  report.categories = request.categories?.length ? request.categories : ["visible_difference"];
  report.evidence = uploaded;
  report.summary = "Claimly organized the submitted evidence and compared only the observations it could support.";

  const daytona = await prepareDaytona(report.caseId, report.listingUrl, report.evidence);
  const nosana = await runNosana(report.evidence, request);
  const verified = await daytona.verify(nosana.findings);
  report.findings = verifyFindings(verified.findings, report.evidence);
  report.providers = [verified.receipt, nosana.receipt];
  report.mode = report.providers.every((receipt) => receipt.mode === "live" && receipt.status === "success") ? "live" : "hybrid";
  if (nosana.receipt.mode === "fallback") report.summary = "Automated visual analysis did not complete. Claimly preserved your submitted evidence without substituting demo findings.";

  report.missingEvidence = recommendations(report);
  finish(report);
  return report;
}

function finish(report: ClaimReport) {
  const readiness = scoreReadiness(report);
  report.evidenceReadiness = readiness.score;
  report.readinessBreakdown = readiness.breakdown;
  report.draftClaim = createDraftClaim(report);
}

function recommendations(report: ClaimReport) {
  const recommendations: string[] = [];
  if (!report.evidence.some((item) => item.type === "listing-screenshot")) recommendations.push("Upload listing screenshots showing the product title, selected variant and specifications.");
  if (!report.evidence.some((item) => item.type === "order-receipt")) recommendations.push("Upload an order confirmation that shows the purchased model or selected variant.");
  if (report.evidence.filter((item) => item.type === "received-item-photo").length < 2) recommendations.push("Photograph the whole item and its model/specification label in clear light.");
  recommendations.push("Photograph all package contents together before making a missing-accessory claim.");
  return recommendations;
}

function demoReceipts(): ProviderReceipt[] {
  return [
    {
      provider: "daytona",
      label: "Isolated evidence investigation",
      mode: "demo",
      status: "success",
      durationMs: 640,
      detail: "Deterministic Daytona-equivalent fixture used; no external sandbox was claimed.",
    },
    {
      provider: "nosana",
      label: "GPU multimodal product analysis",
      mode: "demo",
      status: "success",
      durationMs: 1180,
      detail: "Recorded multimodal fixture used; no Nosana deployment was claimed for this run.",
    },
  ];
}

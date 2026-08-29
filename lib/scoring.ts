import type { ClaimReport, ReadinessBreakdown } from "@/types/claim";

export function scoreReadiness(report: Pick<ClaimReport, "evidence" | "findings">) {
  const evidence = report.evidence;
  const rows: ReadinessBreakdown[] = [
    row("Purchase evidence", 30, evidence.some((item) => item.type === "order-receipt"), "An order confirmation links the product to a purchase."),
    row("Listing evidence", 20, evidence.some((item) => item.type === "listing-screenshot"), "The advertised specifications are preserved."),
    row("Received-item evidence", 20, evidence.some((item) => item.type === "received-item-photo"), "Submitted photos show what arrived."),
    row("Supported discrepancy", 20, report.findings.some((item) => item.classification === "supported_discrepancy" && item.verificationStatus === "supported"), "At least one discrepancy has a verified evidence path."),
    row("Seller conversation", 10, evidence.some((item) => item.type === "seller-conversation"), "A seller conversation can provide useful context."),
  ];
  return { score: rows.reduce((sum, item) => sum + (item.awarded ? item.points : 0), 0), breakdown: rows };
}

function row(label: string, points: number, awarded: boolean, reason: string): ReadinessBreakdown {
  return { label, points, awarded, reason };
}


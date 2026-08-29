import { isClaimable } from "@/lib/language";
import type { ClaimReport, Finding } from "@/types/claim";

export function createDraftClaim(report: ClaimReport) {
  const claimable = report.findings.filter((finding) =>
    ["supported_discrepancy", "possible_discrepancy"].includes(finding.classification)
      && isClaimable(finding.verificationStatus, finding.supportingEvidence),
  );
  const paragraphs = claimable.map((finding) => statement(finding)).join("\n\n");
  return `Subject: Product received differs from the listing — ${report.caseId}\n\nHello,\n\nI am requesting a review of my order because the submitted evidence indicates that the product received differs from the advertised listing.\n\n${paragraphs}\n\nI have attached the referenced listing, order confirmation and product photographs. Please review the evidence and advise on the available refund or replacement process.\n\nThis claim is limited to what the supplied evidence supports. It does not allege fraud or determine authenticity.\n\nThank you.`;
}

function statement(finding: Finding) {
  const ids = finding.supportingEvidence.join(" and ");
  if (finding.classification === "possible_discrepancy") {
    return `${finding.title}: The listing states ${finding.advertised}; ${finding.observed?.toLowerCase()} in the submitted evidence (${ids}). I understand this photograph may not establish the complete package contents.`;
  }
  return `${finding.title}: The listing states ${finding.advertised}, while the received item appears to show ${finding.observed} (${ids}).`;
}


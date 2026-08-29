import { evidenceExists } from "@/lib/evidence";
import { evidenceSafe } from "@/lib/language";
import type { EvidenceItem, Finding } from "@/types/claim";

const allowed = new Set(["supported_discrepancy", "possible_discrepancy", "match", "unable_to_verify", "unsupported"]);

export function verifyFindings(candidates: Finding[], evidence: EvidenceItem[]): Finding[] {
  return candidates.map((finding) => {
    const validClass = allowed.has(finding.classification);
    const hasEvidencePath = finding.supportingEvidence.length > 0 && evidenceExists(finding.supportingEvidence, evidence);
    const supportRequired = finding.classification === "supported_discrepancy" || finding.classification === "match";
    const verificationStatus = !validClass || (supportRequired && !hasEvidencePath)
      ? "unsupported"
      : finding.verificationStatus;
    const classification = verificationStatus === "unsupported" && supportRequired
      ? "unsupported"
      : finding.classification;
    return {
      ...finding,
      classification,
      verificationStatus,
      confidence: Math.max(0, Math.min(100, Math.round(finding.confidence))),
      explanation: evidenceSafe(finding.explanation),
    };
  });
}


import { createHash } from "node:crypto";
import type { ClaimRequest, EvidenceItem, EvidenceType } from "@/types/claim";

const labels: Record<EvidenceType, string> = {
  "listing-screenshot": "Listing evidence",
  "order-receipt": "Order confirmation",
  "received-item-photo": "Received product photo",
  "seller-conversation": "Seller conversation",
};

export function normalizeUploadedEvidence(input: ClaimRequest["evidence"] = []): EvidenceItem[] {
  return input.map((item, index) => {
    const bytes = item.dataUrl?.split(",")[1] || `${item.filename}:${index}`;
    return {
      ...item,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      label: labels[item.type],
      description: `${labels[item.type]} supplied by the claimant.`,
      previewUrl: item.dataUrl,
    };
  });
}

export function evidenceExists(ids: string[], evidence: EvidenceItem[]) {
  const available = new Set(evidence.map((item) => item.id));
  return ids.every((id) => available.has(id));
}


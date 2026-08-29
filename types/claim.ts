export type ClaimCategory =
  | "wrong_product"
  | "wrong_variant"
  | "missing_component"
  | "visible_difference"
  | "visible_defect";

export type FindingClassification =
  | "supported_discrepancy"
  | "possible_discrepancy"
  | "match"
  | "unable_to_verify"
  | "unsupported";

export type VerificationStatus = "supported" | "partially_supported" | "unsupported";
export type ProviderMode = "live" | "demo" | "fallback";
export type ProviderStatus = "success" | "partial" | "failed";

export type ProviderReceipt = {
  provider: "daytona" | "nosana";
  label: string;
  mode: ProviderMode;
  status: ProviderStatus;
  durationMs: number;
  externalId?: string;
  detail: string;
};

export type EvidenceType =
  | "listing-screenshot"
  | "order-receipt"
  | "received-item-photo"
  | "seller-conversation";

export type EvidenceItem = {
  id: string;
  type: EvidenceType;
  filename: string;
  mimeType: string;
  sha256: string;
  label: string;
  description: string;
  previewUrl?: string;
  dataUrl?: string;
};

export type Finding = {
  id: string;
  title: string;
  category: string;
  advertised: string | null;
  observed: string | null;
  classification: FindingClassification;
  confidence: number;
  supportingEvidence: string[];
  verificationStatus: VerificationStatus;
  explanation: string;
};

export type ReadinessBreakdown = {
  label: string;
  points: number;
  awarded: boolean;
  reason: string;
};

export type ClaimRequest = {
  demo?: boolean;
  listingUrl?: string;
  categories?: ClaimCategory[];
  description?: string;
  evidence?: Array<Pick<EvidenceItem, "id" | "type" | "filename" | "mimeType"> & { dataUrl?: string }>;
};

export type ClaimReport = {
  caseId: string;
  createdAt: string;
  mode: "demo" | "hybrid" | "live";
  caseType: "product_discrepancy";
  fictionalDemo: boolean;
  listingUrl: string;
  categories: ClaimCategory[];
  evidenceReadiness: number;
  readinessBreakdown: ReadinessBreakdown[];
  summary: string;
  findings: Finding[];
  missingEvidence: string[];
  evidence: EvidenceItem[];
  draftClaim: string;
  providers: ProviderReceipt[];
};


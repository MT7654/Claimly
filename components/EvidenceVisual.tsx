export function EvidenceVisual({ quadrant = "all", label }: { quadrant?: "all" | "listing" | "item" | "contents" | "label"; label?: string }) {
  if (quadrant === "all") {
    return <img className="evidence-sheet" src="/fixtures/voltedge-evidence.png" alt={label || "Fictional VoltEdge listing and received product evidence"} />;
  }
  return (
    <div className={`evidence-crop crop-${quadrant}`} role="img" aria-label={label || `VoltEdge ${quadrant} evidence`}>
      <span>{quadrant === "item" ? "Received item" : quadrant === "label" ? "Model label" : quadrant === "contents" ? "Package contents" : "Product listing"}</span>
    </div>
  );
}


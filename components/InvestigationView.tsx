"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check, FileCheck2, FolderLock, ScanSearch, Sparkles } from "lucide-react";
import { Brand } from "@/components/Brand";
import { EvidenceVisual } from "@/components/EvidenceVisual";
import type { ClaimReport, ClaimRequest } from "@/types/claim";

const stages = [
  { icon: FolderLock, title: "Preparing evidence", text: "Creating the case workspace and indexing source files", provider: "DAYTONA" },
  { icon: ScanSearch, title: "Understanding the expected product", text: "Reading the listing, order and selected variant", provider: "NOSANA" },
  { icon: Sparkles, title: "Inspecting what arrived", text: "Comparing identity, variant, appearance, contents and condition", provider: "NOSANA" },
  { icon: FileCheck2, title: "Verifying evidence paths", text: "Checking every finding against its source evidence", provider: "DAYTONA" },
];

export function InvestigationView() {
  const params = useParams<{ caseId: string }>();
  const router = useRouter();
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");
  const [claim, setClaim] = useState<ClaimRequest>({});
  const isDemo = params.caseId === "demo-voltedge";
  const preview = useMemo(() => claim.evidence?.find((item) => item.type === "received-item-photo" && item.dataUrl)
    || claim.evidence?.find((item) => item.dataUrl), [claim.evidence]);

  useEffect(() => {
    let alive = true;
    const interval = setInterval(() => setActive((value) => Math.min(value + 1, stages.length - 1)), 760);
    async function run() {
      try {
        const pending = sessionStorage.getItem("claimly:pending");
        const payload: ClaimRequest = isDemo ? { demo: true } : pending ? JSON.parse(pending) : {};
        if (!isDemo && !pending) throw new Error("No pending claim was found. Return to the claim form and add your evidence again.");
        setClaim(payload);
        const response = await fetch("/api/claims/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (!response.ok) throw new Error("The investigation service returned an error.");
        const report = await response.json() as ClaimReport;
        await new Promise((resolve) => setTimeout(resolve, 2500));
        if (!alive) return;
        setActive(stages.length);
        sessionStorage.setItem(`claimly:report:${report.caseId}`, JSON.stringify(report));
        sessionStorage.setItem("claimly:lastCase", report.caseId);
        setTimeout(() => router.replace(`/claim/${report.caseId}/report`), 600);
      } catch (reason) {
        if (alive) setError(reason instanceof Error ? reason.message : "Investigation failed.");
      } finally { clearInterval(interval); }
    }
    run();
    return () => { alive = false; clearInterval(interval); };
  }, [isDemo, router]);

  const evidenceCount = claim.evidence?.length || (isDemo ? 5 : 0);

  return (
    <main className="investigation-page">
      <div className="investigation-nav"><Brand /><span className="demo-pill">{isDemo ? "FICTIONAL DEMO CASE" : "CLAIM ANALYSIS"}</span></div>
      <div className="investigation-grid">
        <section className="investigation-copy"><p className="kicker">INVESTIGATION IN PROGRESS</p><h1>Claimly is checking<br />what the evidence supports.</h1><p>AI observations do not become claim statements until their source paths have been verified.</p><div className="stage-list">{stages.map(({ icon: Icon, ...stage }, index) => { const done = active > index; const current = active === index; return <div key={stage.title} className={`${done ? "done" : ""} ${current ? "active" : ""}`}><span>{done ? <Check /> : <Icon />}</span><p><strong>{stage.title}</strong><small>{stage.text}</small></p><b>{done ? "DONE" : current ? stage.provider : "QUEUED"}</b></div>; })}</div>{error && <div className="analysis-error"><strong>We couldn’t finish this run.</strong><span>{error}</span><button onClick={() => location.reload()}>Try again</button></div>}</section>
        <section className="investigation-visual"><div className="scan-card"><div className="scan-header"><span>Evidence workspace</span><b><i /> ANALYSING</b></div><div className="scan-image">{isDemo ? <EvidenceVisual /> : preview?.dataUrl ? <img className="evidence-sheet" src={preview.dataUrl} alt="Submitted product evidence being analysed" /> : <div className="live-evidence-placeholder"><FileCheck2 /><span>Submitted evidence indexed</span></div>}<span className="scan-line" /><div className="tag tag-a">{isDemo ? "LISTING · X200" : "EXPECTED PRODUCT"}</div><div className="tag tag-b">{isDemo ? "PHOTO 2 · X100" : "RECEIVED ITEM"}</div></div><div className="scan-footer"><span>{evidenceCount} evidence record{evidenceCount === 1 ? "" : "s"} indexed</span><span>SHA-256 manifest created</span></div></div><p className="processing-note"><span /><span /><span /> Comparing expected product against submitted item evidence</p></section>
      </div>
    </main>
  );
}

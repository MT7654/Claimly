"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Check, FileCheck2, FolderLock, ScanSearch, Sparkles } from "lucide-react";
import { Brand } from "@/components/Brand";
import { EvidenceVisual } from "@/components/EvidenceVisual";
import type { ClaimReport, ClaimRequest } from "@/types/claim";

const stages = [
  { icon: FolderLock, title: "Preparing evidence", text: "Creating the case workspace and indexing source files", provider: "DAYTONA" },
  { icon: ScanSearch, title: "Understanding the listing", text: "Extracting advertised product details and included items", provider: "NOSANA" },
  { icon: Sparkles, title: "Inspecting what arrived", text: "Comparing visible model, colour, contents and condition", provider: "NOSANA" },
  { icon: FileCheck2, title: "Verifying evidence paths", text: "Checking every finding against its source evidence", provider: "DAYTONA" },
];

export function InvestigationView() {
  const params = useParams<{ caseId: string }>();
  const router = useRouter();
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const interval = setInterval(() => setActive((value) => Math.min(value + 1, stages.length - 1)), 760);
    async function run() {
      try {
        const pending = sessionStorage.getItem("claimly:pending");
        const payload: ClaimRequest = params.caseId === "demo-voltedge" ? { demo: true } : pending ? JSON.parse(pending) : { demo: true };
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
  }, [params.caseId, router]);

  return (
    <main className="investigation-page">
      <div className="investigation-nav"><Brand /><span className="demo-pill">{params.caseId === "demo-voltedge" ? "FICTIONAL DEMO CASE" : "CLAIM ANALYSIS"}</span></div>
      <div className="investigation-grid">
        <section className="investigation-copy"><p className="kicker">INVESTIGATION IN PROGRESS</p><h1>Claimly is checking<br />what the evidence supports.</h1><p>AI observations do not become claim statements until their source paths have been verified.</p><div className="stage-list">{stages.map(({ icon: Icon, ...stage }, index) => { const done = active > index; const current = active === index; return <div key={stage.title} className={`${done ? "done" : ""} ${current ? "active" : ""}`}><span>{done ? <Check /> : <Icon />}</span><p><strong>{stage.title}</strong><small>{stage.text}</small></p><b>{done ? "DONE" : current ? stage.provider : "QUEUED"}</b></div>; })}</div>{error && <div className="analysis-error"><strong>We couldn’t finish this run.</strong><span>{error}</span><button onClick={() => location.reload()}>Try again</button></div>}</section>
        <section className="investigation-visual"><div className="scan-card"><div className="scan-header"><span>Evidence workspace</span><b><i /> ANALYSING</b></div><div className="scan-image"><EvidenceVisual /><span className="scan-line" /><div className="tag tag-a">LISTING · X200</div><div className="tag tag-b">PHOTO 2 · X100</div></div><div className="scan-footer"><span>5 evidence records indexed</span><span>SHA-256 manifest created</span></div></div><p className="processing-note"><span /><span /><span /> Comparing listing claims against visible product evidence</p></section>
      </div>
    </main>
  );
}


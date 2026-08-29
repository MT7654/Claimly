"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Check, ChevronDown, CircleHelp, Copy, Download, FileCheck2, ImagePlus, Link2, Minus, Printer, ShieldCheck, Sparkles } from "lucide-react";
import { Brand } from "@/components/Brand";
import { EvidenceVisual } from "@/components/EvidenceVisual";
import type { ClaimReport, Finding } from "@/types/claim";

export function ReportView() {
  const params = useParams<{ caseId: string }>();
  const router = useRouter();
  const [report, setReport] = useState<ClaimReport | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const cached = sessionStorage.getItem(`claimly:report:${params.caseId}`);
    if (cached) { setReport(JSON.parse(cached)); return; }
    if (params.caseId === "demo-voltedge") fetch("/api/demo-case").then((response) => response.json()).then(setReport);
  }, [params.caseId]);

  const groups = useMemo(() => report ? {
    discrepancies: report.findings.filter((item) => ["supported_discrepancy", "possible_discrepancy"].includes(item.classification)),
    matches: report.findings.filter((item) => item.classification === "match"),
    unknown: report.findings.filter((item) => item.classification === "unable_to_verify"),
    unsupported: report.findings.filter((item) => item.classification === "unsupported"),
  } : null, [report]);

  if (!report || !groups) return <main className="report-loading"><Brand /><span className="loader" /><p>Loading verified report…</p></main>;
  const evidenceById = new Map(report.evidence.map((item) => [item.id, item]));

  function download(name: string, content: string, type = "text/plain") {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <main className="report-page">
      <header className="report-header"><div className="shell"><Brand /><div><button className="button button-ghost small" onClick={() => window.print()}><Printer /> Print</button><button className="button button-primary small" onClick={() => download(`${report.caseId}-claim-package.json`, JSON.stringify(report, null, 2), "application/json")}><Download /> Download package</button></div></div></header>
      <div className="report-subnav"><div className="shell"><button onClick={() => router.push("/")}><ArrowLeft /> Back to Claimly</button><span>{report.fictionalDemo ? "Fictional demo case" : "Claim report"} · {report.caseId}</span><b>Generated {new Date(report.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</b></div></div>

      <div className="shell report-layout">
        <aside className="report-sidebar"><nav><a href="#overview" className="active">Overview</a><a href="#findings">Findings <b>{report.findings.length}</b></a><a href="#next">What to add next</a><a href="#evidence">Evidence index <b>{report.evidence.length}</b></a><a href="#claim">Claim draft</a><a href="#receipts">Execution receipts</a></nav><div className="sidebar-principle"><ShieldCheck /><p><strong>No evidence path,<br />no claim.</strong><span>Every statement in the draft is linked to evidence.</span></p></div></aside>
        <div className="report-main">
          {report.fictionalDemo && <div className="demo-banner"><Sparkles /><p><strong>You’re viewing a fictional demonstration.</strong><span>No real seller, order, sandbox or deployment is represented by the demo evidence.</span></p></div>}
          <section id="overview" className="report-hero"><div className="score-ring" style={{ "--score": `${report.evidenceReadiness * 3.6}deg` } as React.CSSProperties}><div><strong>{report.evidenceReadiness}</strong><span>/100</span></div></div><div><p className="kicker">EVIDENCE READINESS</p><h1>Your evidence tells a clear story.</h1><p>{report.summary}</p><div className="summary-chips"><span className="chip-red">{groups.discrepancies.length} discrepanc{groups.discrepancies.length === 1 ? "y" : "ies"}</span><span className="chip-green">{groups.matches.length} match</span><span className="chip-grey">{groups.unknown.length} cannot verify</span></div></div></section>

          <section id="findings" className="report-section"><div className="report-section-title"><div><p className="kicker">COMPARISON RESULTS</p><h2>What Claimly found</h2></div><span>{report.findings.length} findings · evidence checked</span></div>{groups.discrepancies.map((finding) => <FindingCard key={finding.id} finding={finding} evidenceById={evidenceById} />)}
            <div className="finding-group"><h3><Check /> Matches</h3><p>Evidence that agrees with the listing is shown too.</p>{groups.matches.map((finding) => <CompactFinding finding={finding} key={finding.id} tone="match" />)}</div>
            <div className="finding-group"><h3><CircleHelp /> Unable to verify</h3><p>These claims cannot be established from the submitted evidence.</p>{groups.unknown.map((finding) => <CompactFinding finding={finding} key={finding.id} tone="unknown" />)}</div>
            <div className="finding-group unsupported"><h3><ShieldCheck /> What Claimly refuses to claim</h3>{groups.unsupported.map((finding) => <CompactFinding finding={finding} key={finding.id} tone="unsupported" />)}</div>
          </section>

          <section id="next" className="report-section"><div className="report-section-title"><div><p className="kicker">STRENGTHEN YOUR CASE</p><h2>What should I photograph next?</h2></div></div><div className="recommendation-grid">{report.missingEvidence.map((item, index) => <article key={item}><span>{index + 1}</span><ImagePlus /><p>{item}</p></article>)}</div></section>

          <section id="evidence" className="report-section"><div className="report-section-title"><div><p className="kicker">SOURCE MATERIAL</p><h2>Evidence index</h2></div><span>SHA-256 identifiers are for file traceability, not legal chain of custody.</span></div><div className="evidence-index">{report.evidence.map((item, index) => <article key={item.id}>{item.previewUrl ? report.fictionalDemo ? <EvidenceVisual quadrant={index === 0 ? "listing" : index === 2 ? "item" : index === 3 ? "label" : index === 4 ? "contents" : "all"} label={item.label} /> : <img className="evidence-sheet" src={item.previewUrl} alt={item.label} /> : <div className="file-placeholder"><FileCheck2 /></div>}<div><small>{item.id}</small><strong>{item.label}</strong><p>{item.description}</p><code>sha256 · {item.sha256.slice(0, 16)}…</code></div></article>)}</div></section>

          <section id="claim" className="report-section"><div className="report-section-title"><div><p className="kicker">FACTUAL DRAFT</p><h2>Your evidence-backed claim</h2></div><button className="button button-ghost small" onClick={async () => { await navigator.clipboard.writeText(report.draftClaim); setCopied(true); setTimeout(() => setCopied(false), 1500); }}><Copy /> {copied ? "Copied" : "Copy"}</button></div><div className="claim-draft"><div className="letter-bar"><span /><span /><span /></div><pre>{report.draftClaim}</pre></div><button className="button button-secondary" onClick={() => download(`${report.caseId}-claim.txt`, report.draftClaim)}><Download /> Download claim draft</button></section>

          <section id="receipts" className="report-section receipts-section"><div className="report-section-title"><div><p className="kicker">EXECUTION TRANSPARENCY</p><h2>Provider receipts</h2></div><span>Receipts are the source of truth for live vs demo execution.</span></div><div className="receipt-grid">{report.providers.map((receipt) => <article key={receipt.provider}><div className={`sponsor-badge ${receipt.provider}`}>{receipt.provider === "daytona" ? "D" : "N"}</div><div><small>{receipt.provider.toUpperCase()}</small><strong>{receipt.label}</strong><p>{receipt.detail}</p><span className={`mode-${receipt.mode}`}>{receipt.mode} · {receipt.status}</span><code>{receipt.durationMs} ms{receipt.externalId ? ` · ${receipt.externalId}` : ""}</code></div></article>)}</div></section>
        </div>
      </div>
    </main>
  );
}

function FindingCard({ finding, evidenceById }: { finding: Finding; evidenceById: Map<string, ClaimReport["evidence"][number]> }) {
  const possible = finding.classification === "possible_discrepancy";
  return <article className={`finding-card ${possible ? "possible" : "supported"}`}><div className="finding-card-top"><span>{possible ? <AlertCircle /> : "↗"}</span><div><small>{possible ? "POSSIBLE DISCREPANCY" : "SUPPORTED DISCREPANCY"}</small><h3>{finding.title}</h3></div><b>{finding.confidence}% confidence</b></div><div className="compare-row"><div><small>ADVERTISED</small><strong>{finding.advertised || "Not stated"}</strong></div><span>→</span><div><small>OBSERVED</small><strong>{finding.observed || "Not visible"}</strong></div></div><p>{finding.explanation}</p><div className="evidence-links"><Link2 /> {finding.supportingEvidence.map((id) => <span key={id}>{evidenceById.get(id)?.label || id}</span>)}</div></article>;
}

function CompactFinding({ finding, tone }: { finding: Finding; tone: string }) {
  return <article className={`compact-finding ${tone}`}><span>{tone === "match" ? <Check /> : tone === "unknown" ? <Minus /> : <ShieldCheck />}</span><div><strong>{finding.title}</strong><p>{finding.explanation}</p></div>{tone === "match" && <b>{finding.advertised} = {finding.observed}</b>}{tone === "unknown" && <b>Cannot verify</b>}{tone === "unsupported" && <b>Excluded from claim</b>}</article>;
}


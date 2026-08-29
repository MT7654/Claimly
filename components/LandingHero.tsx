"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, Check, Minus, ScanSearch, ShieldCheck } from "lucide-react";
import { EvidenceVisual } from "@/components/EvidenceVisual";

export function LandingHero() {
  const router = useRouter();
  const startDemo = () => router.push("/claim/demo-voltedge/investigate");
  return (
    <section className="hero shell">
      <div className="hero-copy">
        <div className="eyebrow"><ShieldCheck size={15} /> Evidence-first product claims</div>
        <h1>Bought something that <em>doesn’t match</em> the listing?</h1>
        <p className="hero-lede">Upload the listing and photos of what arrived. Claimly compares the evidence and prepares a clear, factual refund claim.</p>
        <div className="hero-actions">
          <button className="button button-primary" onClick={() => router.push("/claim/new")}>Analyse my purchase <ArrowRight size={18} /></button>
          <button className="button button-secondary" onClick={startDemo}><ScanSearch size={18} /> View demo case</button>
        </div>
        <p className="hero-note">No account needed for the demo · fictional evidence · no legal conclusions</p>
      </div>
      <div className="hero-visual">
        <div className="case-window">
          <div className="window-bar"><i /><i /><i /><span>Evidence comparison</span><b>DEMO</b></div>
          <div className="comparison-media">
            <div><EvidenceVisual quadrant="listing" /><small>Advertised</small><strong>PowerCore X200</strong></div>
            <div><EvidenceVisual quadrant="item" /><small>Received</small><strong>Model X100</strong></div>
          </div>
          <div className="quick-findings">
            <div><span className="finding-icon mismatch">↗</span><p><small>MODEL</small><strong>X200 → X100</strong></p><b>Supported</b></div>
            <div><span className="finding-icon match"><Check size={14} /></span><p><small>COLOUR</small><strong>Black → Black</strong></p><b className="match-text">Matches</b></div>
            <div><span className="finding-icon unknown"><Minus size={14} /></span><p><small>CAPACITY</small><strong>20,000 mAh → ?</strong></p><b className="unknown-text">Can't verify</b></div>
          </div>
        </div>
        <div className="evidence-chip chip-top"><span>02</span><p><b>Model label found</b><small>Photo 2 · X100</small></p></div>
        <div className="evidence-chip chip-bottom"><ShieldCheck size={19} /><p><b>Evidence checked</b><small>Every claim has a source</small></p></div>
      </div>
    </section>
  );
}

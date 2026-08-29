import Link from "next/link";
import { ArrowRight, Camera, CheckCircle2, FileCheck2, Link2, Scale, Search, ShieldCheck, Sparkles } from "lucide-react";
import { AppHeader } from "@/components/Brand";
import { LandingHero } from "@/components/LandingHero";

const steps = [
  { icon: Link2, n: "01", title: "Add the listing", text: "Share the product page or upload screenshots of the advertised details." },
  { icon: Camera, n: "02", title: "Show what arrived", text: "Add the order confirmation and clear photos of the item, label and contents." },
  { icon: Search, n: "03", title: "Claimly compares", text: "Multimodal analysis identifies matches, differences and facts it cannot verify." },
  { icon: ShieldCheck, n: "04", title: "Evidence is checked", text: "Generated findings are traced back to the exact files that support them." },
  { icon: FileCheck2, n: "05", title: "Review your claim", text: "Download a factual claim draft, evidence index and next-photo recommendations." },
];

export default function Home() {
  return (
    <main>
      <AppHeader action={<><a className="nav-link" href="#how-it-works">How it works</a><Link className="header-cta" href="/claim/new">Start a claim <ArrowRight size={15} /></Link></>} />
      <LandingHero />
      <section className="trust-strip"><div className="shell"><span><CheckCircle2 /> Facts, not accusations</span><span><CheckCircle2 /> Sources for every finding</span><span><CheckCircle2 /> Clear about uncertainty</span></div></section>

      <section id="how-it-works" className="section shell">
        <div className="section-heading"><div><p className="kicker">A clearer path forward</p><h2>From scattered photos to a claim you can stand behind.</h2></div><p>Five simple steps. Claimly does the evidence organisation in between.</p></div>
        <div className="steps-grid">{steps.map(({ icon: Icon, ...step }) => <article className="step-card" key={step.n}><span className="step-number">{step.n}</span><div className="step-icon"><Icon /></div><h3>{step.title}</h3><p>{step.text}</p></article>)}</div>
      </section>

      <section className="principle-section">
        <div className="shell principle-grid">
          <div className="principle-copy"><p className="kicker">Built for objectivity</p><h2>Claimly doesn’t automatically take your side.</h2><p>Strong claims come from clear evidence—not confident-sounding AI. Findings are separated so you can see what is supported, what matches, and what remains uncertain.</p><div className="principle-quote"><Scale /><p><strong>No evidence path, no claim.</strong><span>Unsupported statements never enter the final complaint.</span></p></div></div>
          <div className="classification-stack">
            <article className="class-card class-supported"><span>Supported discrepancy</span><strong>Model X200 → X100</strong><p>Backed by listing specification + Photo 2</p><b>94%</b></article>
            <article className="class-card class-match"><span>Match</span><strong>Colour Black → Black</strong><p>Evidence can support the seller, too</p><b>95%</b></article>
            <article className="class-card class-unknown"><span>Unable to verify</span><strong>Actual battery capacity</strong><p>A photograph cannot establish electrical capacity</p><b>—</b></article>
          </div>
        </div>
      </section>

      <section className="section shell sponsor-section">
        <div className="sponsor-intro"><p className="kicker">Core investigation loop</p><h2>Built with Daytona + Nosana</h2><p>Two sponsor technologies, each doing a job central to the product.</p></div>
        <div className="sponsor-flow">
          <article><div className="sponsor-badge daytona">D</div><p><small>DAYTONA</small><strong>Prepare & verify</strong><span>Creates an isolated case workspace, hashes evidence and checks every finding’s source path.</span></p></article>
          <ArrowRight className="flow-arrow" />
          <article><div className="sponsor-badge nosana">N</div><p><small>NOSANA</small><strong>Interpret visually</strong><span>Runs GPU-powered multimodal analysis across listing images and received-item photos.</span></p></article>
          <ArrowRight className="flow-arrow" />
          <article><div className="sponsor-badge claimly"><Sparkles /></div><p><small>CLAIMLY</small><strong>Generate carefully</strong><span>Includes only verified discrepancies in a clear evidence-backed claim package.</span></p></article>
        </div>
      </section>

      <section className="cta-section"><div className="shell cta-card"><div><p className="kicker light">READY TO COMPARE?</p><h2>Turn a mismatch into a claim<br />that shows its work.</h2></div><div><Link className="button button-light" href="/claim/new">Analyse my purchase <ArrowRight size={18} /></Link><Link className="text-link-light" href="/claim/demo-voltedge/investigate">Try demo case →</Link></div></div></section>
      <footer className="footer shell"><span>Claimly</span><p>Evidence organisation and discrepancy analysis. Not legal advice.</p><span>Daytona HackSprint · Singapore 2026</span></footer>
    </main>
  );
}

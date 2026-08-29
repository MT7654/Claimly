"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Box, Check, ImagePlus, Link2, PackageOpen, Receipt, ShieldAlert, Upload, X } from "lucide-react";
import type { ClaimCategory, ClaimRequest, EvidenceType } from "@/types/claim";

const categories: Array<{ id: ClaimCategory; label: string; text: string; icon: typeof Box }> = [
  { id: "wrong_product", label: "Wrong product or model", text: "The item or model number is different", icon: Box },
  { id: "wrong_variant", label: "Wrong variant", text: "The size, colour or configuration is wrong", icon: Check },
  { id: "missing_component", label: "Missing part or accessory", text: "Something advertised was not included", icon: PackageOpen },
  { id: "visible_difference", label: "Product differs from listing", text: "The visible appearance or features differ", icon: ShieldAlert },
  { id: "visible_defect", label: "Product visibly damaged", text: "There is visible physical damage or a defect", icon: X },
];

type LocalFile = { id: string; file: File; type: EvidenceType; preview?: string };

export function ClaimWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [selected, setSelected] = useState<ClaimCategory[]>([]);
  const [description, setDescription] = useState("");
  const [listingUrl, setListingUrl] = useState("");
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [urlError, setUrlError] = useState("");
  const canContinue = step === 1 ? selected.length > 0 : step === 2 ? Boolean(listingUrl && files.some((item) => item.type === "order-receipt") && files.some((item) => item.type === "received-item-photo")) : true;

  const groups = useMemo(() => ({
    order: files.filter((item) => item.type === "order-receipt"),
    received: files.filter((item) => item.type === "received-item-photo"),
    listing: files.filter((item) => item.type === "listing-screenshot"),
    conversation: files.filter((item) => item.type === "seller-conversation"),
  }), [files]);

  function toggle(id: ClaimCategory) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function addFiles(type: EvidenceType, list: FileList | null) {
    if (!list) return;
    const added = Array.from(list).map((file, index) => ({
      id: `${type.toUpperCase().slice(0, 5)}-${Date.now()}-${index}`,
      file,
      type,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    }));
    setFiles((current) => [...current, ...added]);
  }

  function next() {
    if (step === 2) {
      try { new URL(listingUrl); setUrlError(""); } catch { setUrlError("Enter a complete URL beginning with http:// or https://"); return; }
    }
    setStep((value) => Math.min(3, value + 1));
  }

  async function submit() {
    const evidence = await Promise.all(files.map(async (item) => ({
      id: item.id,
      type: item.type,
      filename: item.file.name,
      mimeType: item.file.type,
      dataUrl: item.file.size <= 1_500_000 ? await toDataUrl(item.file) : undefined,
    })));
    const payload: ClaimRequest = { listingUrl, categories: selected, description, evidence };
    sessionStorage.setItem("claimly:pending", JSON.stringify(payload));
    router.push("/claim/local/investigate");
  }

  return (
    <div className="wizard-shell">
      <div className="wizard-progress"><span style={{ width: `${step * 33.33}%` }} /></div>
      <div className="wizard-top"><button className="icon-button" onClick={() => step > 1 ? setStep(step - 1) : router.push("/")}><ArrowLeft /></button><div><small>STEP {step} OF 3</small><strong>{step === 1 ? "Describe the issue" : step === 2 ? "Add your evidence" : "Review & analyse"}</strong></div><span>{Math.round(step * 33.33)}%</span></div>

      {step === 1 && <section className="wizard-panel"><p className="kicker">LET'S START WITH THE BASICS</p><h1>What went wrong?</h1><p className="wizard-lede">Choose everything that applies. You can add more context below.</p><div className="category-grid">{categories.map(({ icon: Icon, ...item }) => <button key={item.id} className={`category-card ${selected.includes(item.id) ? "selected" : ""}`} onClick={() => toggle(item.id)}><span><Icon /></span><p><strong>{item.label}</strong><small>{item.text}</small></p><i>{selected.includes(item.id) && <Check />}</i></button>)}</div><label className="field"><span>Briefly describe the problem <small>Optional, but helpful</small></span><textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. I ordered the 20,000 mAh model but received a different model. The listing also showed a carrying pouch..." /><small>{description.length}/500</small></label></section>}

      {step === 2 && <section className="wizard-panel wide"><p className="kicker">BUILD THE EVIDENCE SET</p><h1>Show us what was promised—and what arrived.</h1><p className="wizard-lede">Clear, relevant evidence makes the comparison stronger. Uploaded files stay in this local MVP session.</p><label className="field"><span>Product listing URL <b>Required</b></span><div className={`url-input ${urlError ? "invalid" : ""}`}><Link2 /><input value={listingUrl} onChange={(event) => setListingUrl(event.target.value)} placeholder="https://www.example.com/product/..." /></div>{urlError && <em className="field-error">{urlError}</em>}<small>Shopee, Lazada, Amazon or a merchant website. If retrieval fails, add listing screenshots below.</small></label><div className="upload-grid"><UploadBox title="Order or receipt" note="Required · PNG, JPG or PDF" icon={Receipt} files={groups.order} type="order-receipt" add={addFiles} remove={(id) => setFiles(files.filter((item) => item.id !== id))} /><UploadBox title="Product photographs" note="Required · Add 2–5 clear images" icon={ImagePlus} files={groups.received} type="received-item-photo" multiple add={addFiles} remove={(id) => setFiles(files.filter((item) => item.id !== id))} /><UploadBox title="Listing screenshots" note="Recommended fallback evidence" icon={Link2} files={groups.listing} type="listing-screenshot" multiple add={addFiles} remove={(id) => setFiles(files.filter((item) => item.id !== id))} /><UploadBox title="Seller conversation" note="Optional · Screenshots only" icon={ShieldAlert} files={groups.conversation} type="seller-conversation" multiple add={addFiles} remove={(id) => setFiles(files.filter((item) => item.id !== id))} /></div></section>}

      {step === 3 && <section className="wizard-panel review-panel"><p className="kicker">READY TO INVESTIGATE</p><h1>Review your evidence.</h1><p className="wizard-lede">Claimly will compare the listing against the submitted item and exclude any finding it cannot trace to evidence.</p><div className="review-summary"><article><span>Issue categories</span><strong>{selected.length}</strong><p>{selected.map((item) => categories.find((category) => category.id === item)?.label).join(" · ")}</p></article><article><span>Evidence files</span><strong>{files.length}</strong><p>{groups.received.length} product photo{groups.received.length === 1 ? "" : "s"} · {groups.listing.length} listing screenshot{groups.listing.length === 1 ? "" : "s"}</p></article><article><span>Listing source</span><strong><Link2 /></strong><p>{listingUrl}</p></article></div><div className="analysis-promise"><ShieldAlert /><p><strong>Claimly checks generated findings before using them.</strong><span>Analysis can be wrong. Review the evidence and wording before submitting a claim to a seller or marketplace.</span></p></div></section>}

      <div className="wizard-footer"><button className="button button-ghost" onClick={() => step > 1 ? setStep(step - 1) : router.push("/")}>Back</button>{step < 3 ? <button className="button button-primary" disabled={!canContinue} onClick={next}>Continue <ArrowRight /></button> : <button className="button button-primary" onClick={submit}>Analyse my evidence <ArrowRight /></button>}</div>
    </div>
  );
}

function UploadBox({ title, note, icon: Icon, files, type, multiple, add, remove }: { title: string; note: string; icon: typeof Upload; files: LocalFile[]; type: EvidenceType; multiple?: boolean; add: (type: EvidenceType, files: FileList | null) => void; remove: (id: string) => void }) {
  return <div className="upload-box"><div className="upload-title"><Icon /><p><strong>{title}</strong><small>{note}</small></p></div><label className="drop-zone"><Upload /><span>Choose file{multiple ? "s" : ""}</span><small>or drag & drop</small><input type="file" accept="image/png,image/jpeg,application/pdf" multiple={multiple} onChange={(event) => add(type, event.target.files)} /></label>{files.length > 0 && <div className="file-list">{files.map((item) => <div key={item.id}>{item.preview ? <img src={item.preview} alt="" /> : <Receipt />}<p><strong>{item.file.name}</strong><small>{formatBytes(item.file.size)}</small></p><button onClick={() => remove(item.id)} aria-label={`Remove ${item.file.name}`}><X /></button></div>)}</div>}</div>;
}

function formatBytes(value: number) { return value > 1_000_000 ? `${(value / 1_000_000).toFixed(1)} MB` : `${Math.ceil(value / 1000)} KB`; }
function toDataUrl(file: File) { return new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); }); }


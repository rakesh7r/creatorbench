"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Download,
  FileText,
  ImagePlus,
  ListPlus,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  addDays,
  appendLineItem,
  buildSponsorInvoicePdfBlob,
  clearStoredCreatorProfile,
  cloneInvoiceData,
  compareIsoDates,
  DELIVERABLE_TEMPLATES,
  DUE_PRESETS,
  formatMoney,
  formatPercent,
  formatQty,
  getInvoicePageDimensions,
  invoiceDownloadName,
  INVOICE_CURRENCIES,
  INVOICE_STATUSES,
  INVOICE_THEMES,
  lineAmounts,
  logoToDataUrl,
  parseStoredCreatorProfile,
  readStoredCreatorProfileRaw,
  matchingDuePreset,
  MAX_LINE_ITEMS,
  renderSponsorInvoiceCanvas,
  resolveInvoiceTheme,
  saveStoredCreatorProfile,
  subscribeStoredCreatorProfile,
  summarizeInvoice,
  type CreatorProfile,
  type InvoiceCurrency,
  type InvoiceLineItem,
  type InvoicePageFormat,
  type InvoiceStatus,
  type SponsorClient,
  type SponsorInvoiceAssets,
  type SponsorInvoiceData,
} from "@/lib/sponsor-invoice";
import { useIncomingPayload } from "@/lib/use-incoming-payload";
import type { IncomingPayload } from "@/types/workbench";

interface SponsorInvoiceToolViewProps {
  incomingPayload?: IncomingPayload | null;
  onRunComplete: () => void;
}

type EditorTab = "parties" | "invoice" | "lines" | "style";

const fieldClass =
  "w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12.5px] text-ink outline-none placeholder:text-ink-muted focus:border-butter focus-visible:ring-2 focus-visible:ring-butter/40";

const numberClass = `${fieldClass} font-mono tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`;

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  mono = false,
  maxLength,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "date";
  placeholder?: string;
  mono?: boolean;
  maxLength?: number;
  autoComplete?: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-[11.5px] text-ink-muted">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClass} ${mono ? "font-mono text-[12px]" : ""}`}
      />
    </div>
  );
}

function AreaField({
  id,
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-[11.5px] text-ink-muted">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClass} leading-relaxed`}
      />
    </div>
  );
}

function SectionCard({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3.5 rounded-[6px] border border-hairline bg-surface p-4">
      <div className="flex items-center justify-between gap-3 border-b border-hairline pb-2.5">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted">
          {title}
        </h2>
        {action ??
          (hint ? (
            <span className="font-mono text-[10.5px] text-ink-muted">{hint}</span>
          ) : null)}
      </div>
      {children}
    </section>
  );
}

function NumberField({
  id,
  label,
  value,
  max,
  step,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  step: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-[11.5px] text-ink-muted">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={0}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (!Number.isFinite(next)) {
            onChange(0);
            return;
          }
          onChange(Math.min(max, Math.max(0, next)));
        }}
        onWheel={(event) => event.currentTarget.blur()}
        className={numberClass}
      />
    </div>
  );
}

function emptyProfileSnapshot(): string {
  return "";
}

export function SponsorInvoiceToolView({ incomingPayload, onRunComplete }: SponsorInvoiceToolViewProps) {
  const [draft, setDraft] = useState<SponsorInvoiceData>(() => cloneInvoiceData());
  const [profileMode, setProfileMode] = useState<"stored" | "local">("stored");
  const [activeTab, setActiveTab] = useState<EditorTab>("parties");
  const [assets, setAssets] = useState<SponsorInvoiceAssets>({});
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [profileNote, setProfileNote] = useState<string | null>(null);
  const [profileTone, setProfileTone] = useState<"ok" | "error">("ok");

  const storedRaw = useSyncExternalStore(
    subscribeStoredCreatorProfile,
    readStoredCreatorProfileRaw,
    emptyProfileSnapshot
  );
  const storedProfile = useMemo(() => parseStoredCreatorProfile(storedRaw), [storedRaw]);
  const data = useMemo<SponsorInvoiceData>(() => {
    if (profileMode === "stored" && storedProfile) {
      return {
        ...draft,
        creator: storedProfile.creator,
        paymentInstructions: storedProfile.paymentInstructions,
      };
    }
    return draft;
  }, [draft, profileMode, storedProfile]);
  const hasStoredProfile = storedProfile !== null;

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const logoUploadRef = useRef<HTMLInputElement>(null);
  const logoUrlRef = useRef<string | null>(null);

  const theme = useMemo(
    () => resolveInvoiceTheme(data),
    [data]
  );
  const dims = useMemo(
    () => getInvoicePageDimensions(data.pageFormat),
    [data.pageFormat]
  );
  const summary = useMemo(() => summarizeInvoice(data.items), [data.items]);
  const dueRelation = compareIsoDates(data.meta.dueDate, data.meta.issueDate);
  const activePreset = matchingDuePreset(data.meta.issueDate, data.meta.dueDate);

  const revokeLogoUrl = () => {
    if (logoUrlRef.current) {
      URL.revokeObjectURL(logoUrlRef.current);
      logoUrlRef.current = null;
    }
  };

  const rememberLogo = (image: HTMLImageElement, objectUrl: string | null) => {
    revokeLogoUrl();
    logoUrlRef.current = objectUrl;
    setDraft(data);
    setProfileMode("local");
    setAssets({ logoImage: image });
  };

  const clearLogo = () => {
    revokeLogoUrl();
    setDraft(data);
    setProfileMode("local");
    setAssets({ logoImage: null });
  };

  const storedLogoUrl = profileMode === "stored" ? storedProfile?.logoDataUrl ?? "" : "";

  useEffect(() => {
    if (!storedLogoUrl) return;
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (!cancelled) setAssets({ logoImage: image });
    };
    image.src = storedLogoUrl;
    return () => {
      cancelled = true;
    };
  }, [storedLogoUrl]);

  useEffect(() => {
    return () => {
      if (logoUrlRef.current) URL.revokeObjectURL(logoUrlRef.current);
    };
  }, []);

  useEffect(() => {
    const target = previewCanvasRef.current;
    if (!target) return;
    const rendered = renderSponsorInvoiceCanvas(data, assets, 1);
    target.width = rendered.width;
    target.height = rendered.height;
    const ctx = target.getContext("2d");
    ctx?.drawImage(rendered, 0, 0);
  }, [data, assets]);

  const commit = (recipe: (current: SponsorInvoiceData) => SponsorInvoiceData) => {
    setDraft(recipe(data));
    setProfileMode("local");
    setProfileNote(null);
  };

  const updateCreator = (patch: Partial<CreatorProfile>) => {
    commit((current) => ({ ...current, creator: { ...current.creator, ...patch } }));
  };

  const updateSponsor = (patch: Partial<SponsorClient>) => {
    commit((current) => ({ ...current, sponsor: { ...current.sponsor, ...patch } }));
  };

  const updateMeta = (patch: Partial<SponsorInvoiceData["meta"]>) => {
    commit((current) => ({ ...current, meta: { ...current.meta, ...patch } }));
  };

  const updateItem = (id: string, patch: Partial<InvoiceLineItem>) => {
    commit((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const loadLogoFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => rememberLogo(image, url);
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setProfileTone("error");
      setProfileNote("That image could not be read. Try a PNG, JPG, or WebP.");
    };
    image.src = url;
  };

  useIncomingPayload(incomingPayload, ({ kind, file }) => {
    if (kind === "image" && file) loadLogoFile(file);
  });

  const handleSaveProfile = () => {
    const logoDataUrl = assets.logoImage ? logoToDataUrl(assets.logoImage) : undefined;
    const saved = saveStoredCreatorProfile({
      version: 1,
      creator: data.creator,
      paymentInstructions: data.paymentInstructions,
      logoDataUrl,
    });
    if (!saved) {
      setProfileTone("error");
      setProfileNote("Could not save. Browser storage is blocked.");
      return;
    }
    setProfileTone("ok");
    setProfileNote(
      logoDataUrl || !assets.logoImage
        ? "Saved studio profile in this browser."
        : "Saved the studio profile. The logo was too large to store."
    );
  };

  const handleLoadProfile = () => {
    if (!storedProfile) {
      setProfileTone("error");
      setProfileNote("No saved studio profile was found in this browser.");
      return;
    }
    setProfileMode("stored");
    setProfileTone("ok");
    setProfileNote("Reloaded the saved studio profile.");
    if (!storedProfile.logoDataUrl) {
      revokeLogoUrl();
      setAssets({ logoImage: null });
    }
  };

  const handleClearProfile = () => {
    setDraft(data);
    setProfileMode("local");
    clearStoredCreatorProfile();
    setProfileTone("ok");
    setProfileNote("Removed the saved studio profile from this browser.");
  };

  const handleReset = () => {
    revokeLogoUrl();
    setAssets({ logoImage: null });
    setDraft(cloneInvoiceData());
    setProfileMode("local");
    setExportStatus("Restored the sample invoice");
    window.setTimeout(() => setExportStatus(null), 2000);
  };

  const handleIssueDate = (issueDate: string) => {
    if (!issueDate) {
      updateMeta({ issueDate });
      return;
    }
    const preset = matchingDuePreset(data.meta.issueDate, data.meta.dueDate);
    const days = DUE_PRESETS.find((item) => item.id === preset)?.days;
    updateMeta({
      issueDate,
      dueDate: days === undefined ? data.meta.dueDate : addDays(issueDate, days),
    });
  };

  const flash = (message: string) => {
    setExportStatus(message);
    window.setTimeout(() => setExportStatus(null), 2400);
  };

  const handleExportPng = () => {
    const canvas = renderSponsorInvoiceCanvas(data, assets, 2);
    canvas.toBlob((blob) => {
      if (!blob) {
        flash("Could not build the PNG.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = invoiceDownloadName(data, "png");
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      flash(`Saved ${dims.exportWidth} × ${dims.exportHeight} PNG`);
      onRunComplete();
    }, "image/png");
  };

  const handleExportPdf = () => {
    let blob: Blob;
    try {
      blob = buildSponsorInvoicePdfBlob(data, assets);
    } catch {
      flash("Could not build the PDF.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = invoiceDownloadName(data, "pdf");
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    flash(`Exported print-ready ${dims.label} PDF`);
    onRunComplete();
  };

  const atItemLimit = data.items.length >= MAX_LINE_ITEMS;

  const tabs: Array<{ id: EditorTab; label: string; icon: ReactNode; count?: number }> = [
    { id: "parties", label: "Parties", icon: <Users size={13} /> },
    { id: "invoice", label: "Invoice", icon: <FileText size={13} /> },
    { id: "lines", label: "Lines", icon: <ListPlus size={13} />, count: data.items.length },
    { id: "style", label: "Style", icon: <Palette size={13} /> },
  ];

  const statusClass =
    data.meta.status === "PAID"
      ? "border-sage-border bg-sage-bg text-sage"
      : data.meta.status === "DRAFT"
        ? "border-hairline bg-canvas text-ink-muted"
        : "border-butter/40 bg-butter/15 text-ink";

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Sponsor Invoice Generator
          </h1>
          <p className="mt-1 max-w-[62ch] text-[13px] text-ink-muted">
            Bill a brand deal with deliverables, tax, and usage rights, then download a
            print-ready A4 or Letter PDF. The invoice never leaves this browser.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[12px] tabular-nums text-ink">
            {formatMoney(summary.total, data.meta.currency)}
          </span>
          <span className={`rounded-[4px] border px-2 py-1 font-mono text-[10.5px] tracking-[0.08em] ${statusClass}`}>
            {data.meta.status}
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-hover hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
          >
            <Download size={13} />
            <span>High-Res PNG</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter active:scale-[0.99]"
          >
            <FileText size={13} />
            <span>Download {dims.label} PDF</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="grid grid-cols-2 gap-1 rounded-[6px] border border-hairline bg-surface p-1 sm:grid-cols-4">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-[4px] px-2 py-2 text-[11.5px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter ${
                    active
                      ? "bg-butter font-semibold text-butter-ink"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <span className={`font-mono text-[10px] tabular-nums ${active ? "text-butter-ink/80" : "text-ink-muted"}`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeTab === "parties" && (
            <div className="space-y-4">
              <SectionCard title="Creator / Studio" hint="Saved only in this browser">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => logoUploadRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-2 text-[11.5px] font-medium text-ink transition-colors hover:border-butter focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                  >
                    <ImagePlus size={13} />
                    <span>{assets.logoImage ? "Replace brand logo" : "Upload brand logo"}</span>
                  </button>
                  {assets.logoImage && (
                    <button
                      type="button"
                      onClick={clearLogo}
                      aria-label="Remove brand logo"
                      className="rounded-[4px] border border-hairline bg-canvas p-2 text-ink-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                    >
                      <X size={12} />
                    </button>
                  )}
                  <input
                    ref={logoUploadRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) loadLogoFile(file);
                      event.target.value = "";
                    }}
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Field
                    id="creator-name"
                    label="Name"
                    value={data.creator.name}
                    maxLength={80}
                    autoComplete="name"
                    placeholder="Maya Lin"
                    onChange={(name) => updateCreator({ name })}
                  />
                  <Field
                    id="creator-business"
                    label="Business name"
                    value={data.creator.businessName}
                    maxLength={100}
                    autoComplete="organization"
                    placeholder="Lin Studio"
                    onChange={(businessName) => updateCreator({ businessName })}
                  />
                </div>
                <Field
                  id="creator-email"
                  label="Email"
                  type="email"
                  mono
                  value={data.creator.email}
                  maxLength={120}
                  autoComplete="email"
                  placeholder="billing@studio.com"
                  onChange={(email) => updateCreator({ email })}
                />
                <AreaField
                  id="creator-address"
                  label="Address"
                  value={data.creator.address}
                  maxLength={240}
                  rows={3}
                  placeholder={"418 Valencia Street\nSan Francisco, CA 94103"}
                  onChange={(address) => updateCreator({ address })}
                />
                <Field
                  id="creator-tax"
                  label="Tax ID / VAT"
                  mono
                  value={data.creator.taxId}
                  maxLength={40}
                  placeholder="84-2291847"
                  onChange={(taxId) => updateCreator({ taxId })}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="inline-flex items-center gap-1.5 rounded-[4px] bg-butter px-3 py-1.5 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                  >
                    <Save size={13} />
                    <span>Save profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadProfile}
                    disabled={!hasStoredProfile}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink hover:border-hairline-strong disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                  >
                    Reload saved profile
                  </button>
                  <button
                    type="button"
                    onClick={handleClearProfile}
                    disabled={!hasStoredProfile}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                  >
                    Forget saved profile
                  </button>
                </div>
                {profileNote ? (
                  <p
                    role="status"
                    className={`text-[12px] ${profileTone === "ok" ? "text-sage" : "text-ink"}`}
                  >
                    {profileNote}
                  </p>
                ) : profileMode === "stored" && storedProfile ? (
                  <p role="status" className="text-[12px] text-sage">
                    Using your saved studio profile from this browser.
                  </p>
                ) : null}
              </SectionCard>

              <SectionCard title="Sponsor / Client">
                <Field
                  id="sponsor-brand"
                  label="Brand name"
                  value={data.sponsor.brandName}
                  maxLength={100}
                  placeholder="Northwind Audio"
                  onChange={(brandName) => updateSponsor({ brandName })}
                />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Field
                    id="sponsor-contact"
                    label="Contact person"
                    value={data.sponsor.contactPerson}
                    maxLength={80}
                    placeholder="Priya Shah"
                    onChange={(contactPerson) => updateSponsor({ contactPerson })}
                  />
                  <Field
                    id="sponsor-po"
                    label="PO number"
                    mono
                    value={data.sponsor.poNumber}
                    maxLength={40}
                    placeholder="PO-44821"
                    onChange={(poNumber) => updateSponsor({ poNumber })}
                  />
                </div>
                <Field
                  id="sponsor-email"
                  label="Billing email"
                  type="email"
                  mono
                  value={data.sponsor.billingEmail}
                  maxLength={120}
                  autoComplete="off"
                  placeholder="partnerships@brand.com"
                  onChange={(billingEmail) => updateSponsor({ billingEmail })}
                />
              </SectionCard>
            </div>
          )}

          {activeTab === "invoice" && (
            <div className="space-y-4">
              <SectionCard title="Invoice details">
                <Field
                  id="invoice-number"
                  label="Invoice #"
                  mono
                  value={data.meta.invoiceNumber}
                  maxLength={32}
                  placeholder="INV-2026-0148"
                  onChange={(invoiceNumber) => updateMeta({ invoiceNumber })}
                />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Field
                    id="issue-date"
                    label="Issue date"
                    type="date"
                    value={data.meta.issueDate}
                    onChange={handleIssueDate}
                  />
                  <Field
                    id="due-date"
                    label="Due date"
                    type="date"
                    value={data.meta.dueDate}
                    onChange={(dueDate) => updateMeta({ dueDate })}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DUE_PRESETS.map((preset) => {
                    const selected = activePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          updateMeta({
                            dueDate: addDays(data.meta.issueDate, preset.days),
                          })
                        }
                        className={`rounded-[4px] border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter ${
                          selected
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                {dueRelation !== null && dueRelation < 0 && (
                  <p className="text-[12px] text-ink-muted">
                    Due date falls before the issue date.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="invoice-currency" className="text-[11.5px] text-ink-muted">
                      Currency
                    </label>
                    <select
                      id="invoice-currency"
                      value={data.meta.currency}
                      onChange={(event) =>
                        updateMeta({ currency: event.target.value as InvoiceCurrency })
                      }
                      className={fieldClass}
                    >
                      {INVOICE_CURRENCIES.map((currency) => (
                        <option key={currency} value={currency}>
                          {currency}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11.5px] text-ink-muted">Status stamp</span>
                    <div className="grid grid-cols-3 gap-1">
                      {INVOICE_STATUSES.map((status) => {
                        const selected = data.meta.status === status;
                        return (
                          <button
                            key={status}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => updateMeta({ status: status as InvoiceStatus })}
                            className={`rounded-[4px] border px-1.5 py-1.5 font-mono text-[10.5px] tracking-[0.06em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter ${
                              selected
                                ? "border-butter bg-butter font-semibold text-butter-ink"
                                : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                            }`}
                          >
                            {status}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <p className="text-[12px] text-ink-muted">
                  Amounts stay as entered when you switch currency. They are not converted.
                </p>
              </SectionCard>

              <SectionCard title="Payment instructions">
                <AreaField
                  id="payment-instructions"
                  label="Wire, ACH, UPI, Stripe, or PayPal"
                  value={data.paymentInstructions}
                  maxLength={500}
                  rows={5}
                  placeholder={"Wire / ACH · Bank, routing, account\nUPI · name@bank\nPayPal / Stripe · https://pay.studio/invoice"}
                  onChange={(paymentInstructions) => commit((current) => ({ ...current, paymentInstructions }))}
                />
              </SectionCard>

              <SectionCard title="Terms and usage rights">
                <AreaField
                  id="invoice-terms"
                  label="Usage rights note"
                  value={data.terms}
                  maxLength={500}
                  rows={5}
                  placeholder="Where the sponsor can run the work, for how long, and what exclusivity covers."
                  onChange={(terms) => commit((current) => ({ ...current, terms }))}
                />
              </SectionCard>
            </div>
          )}

          {activeTab === "lines" && (
            <SectionCard
              title={`Deliverables (${data.items.length}/${MAX_LINE_ITEMS})`}
              action={
                <button
                  type="button"
                  onClick={() =>
                    commit((current) => ({ ...current, items: appendLineItem(current.items) }))
                  }
                  disabled={atItemLimit}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink hover:border-butter disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                >
                  <Plus size={12} />
                  <span>Blank line</span>
                </button>
              }
            >
              <div className="flex flex-wrap gap-1.5">
                {DELIVERABLE_TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    disabled={atItemLimit}
                    onClick={() =>
                      commit((current) => ({
                        ...current,
                        items: appendLineItem(current.items, {
                          description: template.description,
                          rate: template.rate,
                          qty: 1,
                        }),
                      }))
                    }
                    className="rounded-[4px] border border-hairline bg-canvas px-2 py-1 text-left text-[11px] font-medium text-ink hover:border-butter disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                  >
                    {template.description}
                  </button>
                ))}
              </div>

              {data.items.length === 0 ? (
                <p className="text-[12.5px] text-ink-muted">
                  No deliverables yet. Add a blank line or start from a template.
                </p>
              ) : (
                <div className="divide-y divide-hairline">
                  {data.items.map((item, index) => {
                    const amounts = lineAmounts(item);
                    return (
                      <div key={item.id} className="space-y-2.5 py-3 first:pt-0">
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <label htmlFor={`line-desc-${item.id}`} className="text-[11.5px] text-ink-muted">
                              Deliverable {index + 1}
                            </label>
                            <input
                              id={`line-desc-${item.id}`}
                              value={item.description}
                              maxLength={120}
                              onChange={(event) =>
                                updateItem(item.id, { description: event.target.value })
                              }
                              className={fieldClass}
                            />
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${item.description.trim() || "deliverable"}`}
                            onClick={() =>
                              commit((current) => ({
                                ...current,
                                items: current.items.filter((entry) => entry.id !== item.id),
                              }))
                            }
                            className="mt-5 rounded-[4px] border border-hairline bg-canvas p-2 text-ink-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <NumberField
                            id={`line-qty-${item.id}`}
                            label="Qty"
                            value={item.qty}
                            max={9999}
                            step="1"
                            onChange={(qty) => updateItem(item.id, { qty })}
                          />
                          <NumberField
                            id={`line-rate-${item.id}`}
                            label="Rate"
                            value={item.rate}
                            max={999999999}
                            step="0.01"
                            onChange={(rate) => updateItem(item.id, { rate })}
                          />
                          <NumberField
                            id={`line-tax-${item.id}`}
                            label="Tax %"
                            value={item.taxPercent}
                            max={100}
                            step="0.01"
                            onChange={(taxPercent) => updateItem(item.id, { taxPercent })}
                          />
                          <NumberField
                            id={`line-disc-${item.id}`}
                            label="Discount %"
                            value={item.discountPercent}
                            max={100}
                            step="0.01"
                            onChange={(discountPercent) =>
                              updateItem(item.id, { discountPercent })
                            }
                          />
                        </div>
                        <p className="text-right font-mono text-[12px] tabular-nums text-ink">
                          {formatQty(item.qty)} × {formatMoney(item.rate, data.meta.currency)}
                          {item.discountPercent > 0 ? ` − ${formatPercent(item.discountPercent)}` : ""}
                          {item.taxPercent > 0 ? ` + ${formatPercent(item.taxPercent)} tax` : ""}
                          {" = "}
                          {formatMoney(amounts.total, data.meta.currency)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              <dl className="space-y-1.5 border-t border-hairline pt-3 text-[12.5px]">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-muted">Subtotal</dt>
                  <dd className="font-mono tabular-nums text-ink">
                    {formatMoney(summary.subtotal, data.meta.currency)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-muted">Discount</dt>
                  <dd className="font-mono tabular-nums text-ink">
                    −{formatMoney(summary.discount, data.meta.currency)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-muted">Tax</dt>
                  <dd className="font-mono tabular-nums text-ink">
                    {formatMoney(summary.tax, data.meta.currency)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 pt-1 text-[14px] font-semibold text-ink">
                  <dt>Total</dt>
                  <dd className="font-mono tabular-nums">
                    {formatMoney(summary.total, data.meta.currency)}
                  </dd>
                </div>
              </dl>
            </SectionCard>
          )}

          {activeTab === "style" && (
            <SectionCard title="Paper and theme">
              <div className="space-y-1.5">
                <span className="text-[11.5px] text-ink-muted">Page size</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["a4", "letter"] as InvoicePageFormat[]).map((format) => {
                    const selected = data.pageFormat === format;
                    const label = format === "a4" ? "A4" : "US Letter";
                    return (
                      <button
                        key={format}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => commit((current) => ({ ...current, pageFormat: format }))}
                        className={`rounded-[4px] border px-2.5 py-2 text-[12px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter ${
                          selected
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {INVOICE_THEMES.map((option) => {
                  const selected = data.themeId === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        commit((current) => ({ ...current, themeId: option.id, accentOverride: undefined }))
                      }
                      className={`flex items-center gap-2.5 rounded-[5px] border p-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter ${
                        selected
                          ? "border-butter bg-surface-active"
                          : "border-hairline bg-canvas hover:border-hairline-strong"
                      }`}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-end justify-end rounded-[4px] border border-black/15 p-1"
                        style={{ backgroundColor: option.bg }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: option.accent }}
                        />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-semibold text-ink">
                          {option.name}
                        </span>
                        <span className="block truncate text-[11px] text-ink-muted">
                          {option.blurb}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="invoice-accent" className="text-[11.5px] text-ink-muted">
                  Custom accent color
                </label>
                <div className="flex items-center justify-between rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5">
                  <div className="flex items-center gap-2.5">
                    <input
                      id="invoice-accent"
                      type="color"
                      value={theme.accent}
                      onChange={(event) =>
                        commit((current) => ({ ...current, accentOverride: event.target.value }))
                      }
                      className="h-6 w-8 cursor-pointer bg-transparent"
                    />
                    <span className="font-mono text-[12px] text-ink">{theme.accent}</span>
                  </div>
                  {data.accentOverride && (
                    <button
                      type="button"
                      onClick={() =>
                        commit((current) => ({ ...current, accentOverride: undefined }))
                      }
                      className="inline-flex items-center gap-1 rounded border border-hairline px-2 py-0.5 text-[11px] text-ink-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-butter"
                    >
                      <X size={11} />
                      <span>Theme default</span>
                    </button>
                  )}
                </div>
              </div>
            </SectionCard>
          )}
        </div>

        <div className="flex flex-col items-center rounded-[6px] border border-hairline bg-surface bg-dot-grid p-5 lg:sticky lg:top-6 lg:col-span-7">
          <div className="mb-3.5 flex w-full flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-muted">
            <span className="font-mono">
              {dims.exportWidth} × {dims.exportHeight} px · {dims.label} · 300 dpi · {theme.name}
            </span>
            {exportStatus ? (
              <span role="status" className="rounded bg-sage-bg px-2 py-0.5 font-mono text-[11px] text-sage">
                {exportStatus}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-mono text-ink-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-sage" />
                Live print preview
              </span>
            )}
          </div>
          <div className="flex w-full max-w-[500px] items-center justify-center">
            <canvas
              ref={previewCanvasRef}
              aria-label="Sponsor invoice live preview"
              className="w-full rounded-[6px] border border-hairline-strong shadow-xl"
            />
          </div>
          <div className="mt-4 flex w-full items-center justify-between border-t border-hairline pt-3 text-[11px] text-ink-muted">
            <span>Rendered locally with canvas and a PDF 1.4 writer</span>
            <span className="font-mono text-sage">0 bytes uploaded</span>
          </div>
        </div>
      </div>
    </div>
  );
}

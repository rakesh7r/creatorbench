"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Briefcase,
  Download,
  FileText,
  ImagePlus,
  Palette,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  UserCircle2,
  X,
} from "lucide-react";
import {
  buildMediaKitPdfBlob,
  DEFAULT_MEDIA_KIT_DATA,
  getMediaKitDimensions,
  getMediaKitTheme,
  getPlatformPreset,
  MEDIA_KIT_THEMES,
  PLATFORM_PRESETS,
  renderMediaKitCanvas,
  type MediaKitAssets,
  type MediaKitData,
  type MediaKitPageFormat,
  type MediaKitProfile,
  type PlatformKey,
  type PlatformMetric,
  type RateCardPackage,
} from "@/lib/media-kit";
import type { IncomingPayload } from "@/types/workbench";

interface MediaKitToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

type EditorTab = "profile" | "metrics" | "rates" | "style";

export function MediaKitToolView({
  incomingPayload,
  onRunComplete,
}: MediaKitToolViewProps) {
  const [data, setData] = useState<MediaKitData>(DEFAULT_MEDIA_KIT_DATA);
  const [activeTab, setActiveTab] = useState<EditorTab>("profile");
  const [assets, setAssets] = useState<MediaKitAssets>({});
  const [partnerDraft, setPartnerDraft] = useState("");
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const avatarUploadRef = useRef<HTMLInputElement>(null);
  const coverUploadRef = useRef<HTMLInputElement>(null);
  const objectUrlsRef = useRef<{ avatar: string | null; cover: string | null }>({
    avatar: null,
    cover: null,
  });

  const theme = useMemo(() => getMediaKitTheme(data.themeId), [data.themeId]);
  const dims = useMemo(
    () => getMediaKitDimensions(data.pageFormat),
    [data.pageFormat]
  );

  // Load incoming image file as avatar if routed directly with an image payload
  useEffect(() => {
    if (incomingPayload?.kind !== "image" || !incomingPayload.file) return;
    const url = URL.createObjectURL(incomingPayload.file);
    const img = new Image();
    img.onload = () => {
      const urls = objectUrlsRef.current;
      if (urls.avatar) {
        URL.revokeObjectURL(urls.avatar);
      }
      urls.avatar = url;
      setAssets((prev) => ({ ...prev, avatarImage: img }));
    };
    img.src = url;
  }, [incomingPayload]);

  // Revoke object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      if (urls.avatar) {
        URL.revokeObjectURL(urls.avatar);
      }
      if (urls.cover) {
        URL.revokeObjectURL(urls.cover);
      }
    };
  }, []);

  // Live high-DPI canvas render
  useEffect(() => {
    const target = previewCanvasRef.current;
    if (!target) return;
    const rendered = renderMediaKitCanvas(data, assets);
    target.width = rendered.width;
    target.height = rendered.height;
    const ctx = target.getContext("2d");
    ctx?.drawImage(rendered, 0, 0);
  }, [data, assets]);

  const loadAssetImage = (
    file: File,
    slot: "avatarImage" | "coverImage"
  ) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const key = slot === "avatarImage" ? "avatar" : "cover";
      const urls = objectUrlsRef.current;
      if (urls[key]) URL.revokeObjectURL(urls[key]);
      urls[key] = url;
      setAssets((prev) => ({ ...prev, [slot]: img }));
    };
    img.src = url;
  };

  const clearAssetImage = (slot: "avatarImage" | "coverImage") => {
    const key = slot === "avatarImage" ? "avatar" : "cover";
    const urls = objectUrlsRef.current;
    if (urls[key]) {
      URL.revokeObjectURL(urls[key]);
      urls[key] = null;
    }
    setAssets((prev) => ({ ...prev, [slot]: null }));
  };

  const updateProfile = (patch: Partial<MediaKitProfile>) => {
    setData((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  };

  const updateMetric = (id: string, patch: Partial<PlatformMetric>) => {
    setData((prev) => ({
      ...prev,
      metrics: prev.metrics.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const handleAddMetric = () => {
    if (data.metrics.length >= 6) return;
    const used = new Set(data.metrics.map((m) => m.platform));
    const nextPreset =
      PLATFORM_PRESETS.find((p) => !used.has(p.key)) ?? PLATFORM_PRESETS[0];
    const nextMetric: PlatformMetric = {
      id: `m-${Date.now()}`,
      platform: nextPreset.key,
      followers: "25K",
      followersLabel: nextPreset.defaultFollowersLabel,
      engagement: "6.5% avg engagement",
      handle: "@creator",
    };
    setData((prev) => ({ ...prev, metrics: [...prev.metrics, nextMetric] }));
  };

  const handleDeleteMetric = (id: string) => {
    setData((prev) => ({
      ...prev,
      metrics: prev.metrics.filter((m) => m.id !== id),
    }));
  };

  const updatePackage = (id: string, patch: Partial<RateCardPackage>) => {
    setData((prev) => ({
      ...prev,
      packages: prev.packages.map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    }));
  };

  const handleAddPackage = () => {
    if (data.packages.length >= 6) return;
    const nextPkg: RateCardPackage = {
      id: `pkg-${Date.now()}`,
      name: "Custom Deliverable",
      price: "$1,800",
      deliverable: "1 placement + tracked link",
      description:
        "Tailored brand partnership tailored to your campaign goals and launch timeline.",
      featured: false,
    };
    setData((prev) => ({
      ...prev,
      packages: [...prev.packages, nextPkg],
    }));
  };

  const handleDeletePackage = (id: string) => {
    setData((prev) => ({
      ...prev,
      packages: prev.packages.filter((p) => p.id !== id),
    }));
  };

  const handleAddPartner = () => {
    const trimmed = partnerDraft.trim();
    if (!trimmed) return;
    setData((prev) => ({
      ...prev,
      partners: prev.partners.includes(trimmed)
        ? prev.partners
        : [...prev.partners, trimmed],
    }));
    setPartnerDraft("");
  };

  const handleRemovePartner = (partner: string) => {
    setData((prev) => ({
      ...prev,
      partners: prev.partners.filter((p) => p !== partner),
    }));
  };

  const handleResetSample = () => {
    setData(DEFAULT_MEDIA_KIT_DATA);
    clearAssetImage("avatarImage");
    clearAssetImage("coverImage");
    setExportStatus("Reset to sample template");
    setTimeout(() => setExportStatus(null), 2000);
  };

  const fileSlug = (data.profile.name.trim() || "creator")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const handleExportPng = () => {
    const canvas = renderMediaKitCanvas(data, assets);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${fileSlug}-media-kit-${data.pageFormat}.png`;
    a.click();
    setExportStatus(`Saved high-res ${dims.label} PNG`);
    setTimeout(() => setExportStatus(null), 2400);
    onRunComplete();
  };

  const handleExportPdf = () => {
    const blob = buildMediaKitPdfBlob(data, assets);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileSlug}-media-kit-${data.pageFormat}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportStatus(`Exported print-ready ${dims.label} PDF`);
    setTimeout(() => setExportStatus(null), 2600);
    onRunComplete();
  };

  const tabs: Array<{
    id: EditorTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    {
      id: "profile",
      label: "Profile",
      icon: <UserCircle2 size={13} />,
    },
    {
      id: "metrics",
      label: "Metrics",
      icon: <BarChart3 size={13} />,
      count: data.metrics.length,
    },
    {
      id: "rates",
      label: "Rate Card",
      icon: <Briefcase size={13} />,
      count: data.packages.length,
    },
    {
      id: "style",
      label: "Style & Brands",
      icon: <Palette size={13} />,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-5 py-7 lg:px-9">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            Creator Media Kit &amp; Rate Card
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Build a 1-page sponsorship deck with live audience stats, packages,
            and brand proof — export print-ready A4/Letter PDFs 100% locally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetSample}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink-muted transition-colors hover:border-hairline-strong hover:bg-surface-hover hover:text-ink"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-hairline bg-surface px-3 py-2 text-[12px] font-medium text-ink transition-colors hover:border-hairline-strong hover:bg-surface-hover"
          >
            <Download size={13} />
            <span>High-Res PNG</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-[5px] bg-butter px-3.5 py-2 text-[12px] font-semibold text-butter-ink transition-colors hover:bg-butter-hover active:scale-[0.99]"
          >
            <FileText size={13} />
            <span>Export {dims.label} PDF</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* LEFT: Sectioned Editor */}
        <div className="lg:col-span-5 space-y-4">
          {/* Section Tab Strip */}
          <div className="grid grid-cols-4 gap-1 rounded-[6px] border border-hairline bg-surface p-1">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-[4px] px-2 py-2 text-[11.5px] font-medium transition-colors ${
                    active
                      ? "bg-butter font-semibold text-butter-ink"
                      : "text-ink-muted hover:bg-surface-hover hover:text-ink"
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <span
                      className={`tabular-nums font-mono text-[10px] ${
                        active ? "text-butter-ink/80" : "text-ink-subtle"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* TAB 1: PROFILE */}
          {activeTab === "profile" && (
            <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-hairline pb-2.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
                  Creator Identity &amp; Media
                </span>
                <span className="font-mono text-[10.5px] text-ink-subtle">
                  Local-only uploads
                </span>
              </div>

              {/* Avatar & Cover Banner Uploads */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => avatarUploadRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-2 text-[11.5px] font-medium text-ink transition-colors hover:border-butter"
                  >
                    <UserCircle2 size={13} />
                    <span>
                      {assets.avatarImage ? "Swap Avatar" : "Avatar Photo"}
                    </span>
                  </button>
                  {assets.avatarImage && (
                    <button
                      type="button"
                      onClick={() => clearAssetImage("avatarImage")}
                      title="Remove avatar"
                      className="rounded-[4px] border border-hairline bg-canvas p-2 text-ink-muted hover:text-ink"
                    >
                      <X size={12} />
                    </button>
                  )}
                  <input
                    ref={avatarUploadRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) loadAssetImage(file, "avatarImage");
                      e.target.value = "";
                    }}
                  />
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => coverUploadRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-2 text-[11.5px] font-medium text-ink transition-colors hover:border-butter"
                  >
                    <ImagePlus size={13} />
                    <span>
                      {assets.coverImage ? "Swap Banner" : "Cover Banner"}
                    </span>
                  </button>
                  {assets.coverImage && (
                    <button
                      type="button"
                      onClick={() => clearAssetImage("coverImage")}
                      title="Remove cover banner"
                      className="rounded-[4px] border border-hairline bg-canvas p-2 text-ink-muted hover:text-ink"
                    >
                      <X size={12} />
                    </button>
                  )}
                  <input
                    ref={coverUploadRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) loadAssetImage(file, "coverImage");
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-subtle">
                    Creator Name
                  </label>
                  <input
                    type="text"
                    value={data.profile.name}
                    onChange={(e) => updateProfile({ name: e.target.value })}
                    placeholder="Maya Lin"
                    className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12.5px] font-medium text-ink outline-none focus:border-butter"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-subtle">
                    Location
                  </label>
                  <input
                    type="text"
                    value={data.profile.location}
                    onChange={(e) =>
                      updateProfile({ location: e.target.value })
                    }
                    placeholder="San Francisco, CA"
                    className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">
                  Niche / Tagline
                </label>
                <input
                  type="text"
                  value={data.profile.tagline}
                  onChange={(e) => updateProfile({ tagline: e.target.value })}
                  placeholder="Design Systems, Indie Software & Creative Workflows"
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">
                  Creator Bio
                </label>
                <textarea
                  rows={3}
                  value={data.profile.bio}
                  onChange={(e) => updateProfile({ bio: e.target.value })}
                  placeholder="Concise 2–3 sentence overview of your audience and content style..."
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-2 text-[12px] leading-relaxed text-ink outline-none focus:border-butter"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-subtle">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={data.profile.email}
                    onChange={(e) => updateProfile({ email: e.target.value })}
                    placeholder="partnerships@studio.co"
                    className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[11.5px] text-ink outline-none focus:border-butter"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-subtle">Website</label>
                  <input
                    type="text"
                    value={data.profile.website}
                    onChange={(e) => updateProfile({ website: e.target.value })}
                    placeholder="mayalin.studio"
                    className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 font-mono text-[11.5px] text-ink outline-none focus:border-butter"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">
                  Availability Badge
                </label>
                <input
                  type="text"
                  value={data.profile.availability}
                  onChange={(e) =>
                    updateProfile({ availability: e.target.value })
                  }
                  placeholder="Booking Q2–Q3 Campaigns"
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-ink-subtle">
                  Audience Demographics Strip
                </label>
                <input
                  type="text"
                  value={data.profile.demographics}
                  onChange={(e) =>
                    updateProfile({ demographics: e.target.value })
                  }
                  placeholder="74% US/EU · Founders & Engineers · Ages 24–42"
                  className="w-full rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                />
              </div>
            </div>
          )}

          {/* TAB 2: AUDIENCE & PLATFORM METRICS */}
          {activeTab === "metrics" && (
            <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-3.5">
              <div className="flex items-center justify-between border-b border-hairline pb-2.5">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
                  Audience &amp; Platform Metrics ({data.metrics.length}/6)
                </span>
                <button
                  type="button"
                  onClick={handleAddMetric}
                  disabled={data.metrics.length >= 6}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:border-butter disabled:opacity-40"
                >
                  <Plus size={12} />
                  <span>Add Channel</span>
                </button>
              </div>

              <div className="space-y-3">
                {data.metrics.map((metric) => {
                  const preset = getPlatformPreset(metric.platform);
                  return (
                    <div
                      key={metric.id}
                      className="rounded-[5px] border border-hairline bg-canvas p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: preset.color }}
                          />
                          <select
                            value={metric.platform}
                            onChange={(e) => {
                              const nextKey = e.target.value as PlatformKey;
                              const nextPreset = getPlatformPreset(nextKey);
                              updateMetric(metric.id, {
                                platform: nextKey,
                                followersLabel:
                                  nextPreset.defaultFollowersLabel,
                              });
                            }}
                            className="rounded-[4px] border border-hairline bg-surface px-2 py-1 text-[12px] font-medium text-ink outline-none focus:border-butter"
                          >
                            {PLATFORM_PRESETS.map((p) => (
                              <option key={p.key} value={p.key}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteMetric(metric.id)}
                          title="Remove channel"
                          className="rounded p-1 text-ink-subtle hover:bg-surface-hover hover:text-ink"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[10.5px] text-ink-subtle">
                            Audience Count
                          </label>
                          <input
                            type="text"
                            value={metric.followers}
                            onChange={(e) =>
                              updateMetric(metric.id, {
                                followers: e.target.value,
                              })
                            }
                            placeholder="148K"
                            className="w-full rounded-[4px] border border-hairline bg-surface px-2 py-1 font-mono text-[12px] font-semibold text-ink outline-none focus:border-butter"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10.5px] text-ink-subtle">
                            Unit Label
                          </label>
                          <input
                            type="text"
                            value={metric.followersLabel}
                            onChange={(e) =>
                              updateMetric(metric.id, {
                                followersLabel: e.target.value,
                              })
                            }
                            placeholder="Subscribers"
                            className="w-full rounded-[4px] border border-hairline bg-surface px-2 py-1 text-[12px] text-ink outline-none focus:border-butter"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[10.5px] text-ink-subtle">
                            Engagement / Views
                          </label>
                          <input
                            type="text"
                            value={metric.engagement}
                            onChange={(e) =>
                              updateMetric(metric.id, {
                                engagement: e.target.value,
                              })
                            }
                            placeholder="92K avg views"
                            className="w-full rounded-[4px] border border-hairline bg-surface px-2 py-1 text-[11.5px] text-ink outline-none focus:border-butter"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10.5px] text-ink-subtle">
                            Handle / Publication
                          </label>
                          <input
                            type="text"
                            value={metric.handle}
                            onChange={(e) =>
                              updateMetric(metric.id, {
                                handle: e.target.value,
                              })
                            }
                            placeholder="@handle"
                            className="w-full rounded-[4px] border border-hairline bg-surface px-2 py-1 font-mono text-[11.5px] text-ink outline-none focus:border-butter"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                {data.metrics.length === 0 && (
                  <div className="rounded-[5px] border border-dashed border-hairline-strong py-6 text-center text-[12px] text-ink-muted">
                    No channels added yet. Click &ldquo;Add Channel&rdquo; to
                    showcase your audience reach.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: RATE CARD & PACKAGES */}
          {activeTab === "rates" && (
            <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-3.5">
              <div className="flex items-center justify-between border-b border-hairline pb-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[11.5px] font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={data.showRateCard}
                    onChange={(e) =>
                      setData((prev) => ({
                        ...prev,
                        showRateCard: e.target.checked,
                      }))
                    }
                  />
                  <span>Show Rate Card ({data.packages.length}/6)</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddPackage}
                  disabled={data.packages.length >= 6}
                  className="inline-flex items-center gap-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:border-butter disabled:opacity-40"
                >
                  <Plus size={12} />
                  <span>Add Package</span>
                </button>
              </div>

              <div className="space-y-3">
                {data.packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className={`rounded-[5px] border bg-canvas p-3 space-y-2.5 ${
                      pkg.featured ? "border-butter/70" : "border-hairline"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={pkg.name}
                        onChange={(e) =>
                          updatePackage(pkg.id, { name: e.target.value })
                        }
                        placeholder="Package Name"
                        className="flex-1 rounded-[4px] border border-hairline bg-surface px-2 py-1 text-[12px] font-semibold text-ink outline-none focus:border-butter"
                      />
                      <input
                        type="text"
                        value={pkg.price}
                        onChange={(e) =>
                          updatePackage(pkg.id, { price: e.target.value })
                        }
                        placeholder="$2,500"
                        className="w-[88px] rounded-[4px] border border-hairline bg-surface px-2 py-1 text-right font-mono text-[12px] font-semibold text-butter outline-none focus:border-butter"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updatePackage(pkg.id, { featured: !pkg.featured })
                        }
                        title={
                          pkg.featured
                            ? "Unmark featured bundle"
                            : "Highlight as Best Value / Bundle"
                        }
                        className={`rounded p-1 transition-colors ${
                          pkg.featured
                            ? "bg-butter text-butter-ink"
                            : "text-ink-subtle hover:bg-surface-hover hover:text-ink"
                        }`}
                      >
                        <Star size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePackage(pkg.id)}
                        title="Delete package"
                        className="rounded p-1 text-ink-subtle hover:bg-surface-hover hover:text-ink"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={pkg.deliverable}
                      onChange={(e) =>
                        updatePackage(pkg.id, { deliverable: e.target.value })
                      }
                      placeholder="Deliverables (e.g. 60s mid-roll + pinned link)"
                      className="w-full rounded-[4px] border border-hairline bg-surface px-2 py-1 font-mono text-[11px] text-ink-muted outline-none focus:border-butter"
                    />

                    <textarea
                      rows={2}
                      value={pkg.description}
                      onChange={(e) =>
                        updatePackage(pkg.id, { description: e.target.value })
                      }
                      placeholder="Short value proposition for brands..."
                      className="w-full rounded-[4px] border border-hairline bg-surface px-2 py-1.5 text-[11.5px] leading-snug text-ink outline-none focus:border-butter"
                    />
                  </div>
                ))}

                {data.packages.length === 0 && (
                  <div className="rounded-[5px] border border-dashed border-hairline-strong py-6 text-center text-[12px] text-ink-muted">
                    No packages configured. Add deliverable tiers or bundle
                    deals for your rate card.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: STYLE, THEME & PAST BRAND PARTNERS */}
          {activeTab === "style" && (
            <div className="space-y-4">
              {/* Theme & Page Size */}
              <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-hairline pb-2.5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-subtle">
                    Studio Theme &amp; Page Size
                  </span>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { id: "a4", label: "A4" },
                        { id: "letter", label: "US Letter" },
                      ] as Array<{ id: MediaKitPageFormat; label: string }>
                    ).map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() =>
                          setData((prev) => ({ ...prev, pageFormat: fmt.id }))
                        }
                        className={`rounded-[4px] border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                          data.pageFormat === fmt.id
                            ? "border-butter bg-butter font-semibold text-butter-ink"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4 Studio Themes */}
                <div className="grid grid-cols-2 gap-2">
                  {MEDIA_KIT_THEMES.map((t) => {
                    const selected = data.themeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setData((prev) => ({ ...prev, themeId: t.id }))
                        }
                        className={`flex items-center gap-2.5 rounded-[5px] border p-2 text-left transition-colors ${
                          selected
                            ? "border-butter bg-surface-active"
                            : "border-hairline bg-canvas hover:border-hairline-strong"
                        }`}
                      >
                        <span
                          className="flex h-8 w-8 shrink-0 items-end justify-end rounded-[4px] border border-black/15 p-1"
                          style={{ backgroundColor: t.bg }}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: t.accent }}
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[12px] font-semibold text-ink">
                            {t.name}
                          </div>
                          <div className="font-mono text-[10px] text-ink-subtle">
                            {t.accent.toUpperCase()}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Accent Color */}
                <div className="space-y-1.5">
                  <label className="text-[11px] text-ink-subtle">
                    Custom Accent Color
                  </label>
                  <div className="flex items-center justify-between rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="color"
                        value={data.accentOverride || theme.accent}
                        onChange={(e) =>
                          setData((prev) => ({
                            ...prev,
                            accentOverride: e.target.value,
                          }))
                        }
                        className="h-6 w-8 cursor-pointer bg-transparent"
                      />
                      <span className="font-mono text-[12px] text-ink">
                        {(data.accentOverride || theme.accent).toUpperCase()}
                      </span>
                    </div>
                    {data.accentOverride && (
                      <button
                        type="button"
                        onClick={() =>
                          setData((prev) => ({
                            ...prev,
                            accentOverride: undefined,
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded border border-hairline px-2 py-0.5 text-[11px] text-ink-muted hover:text-ink"
                      >
                        <X size={11} />
                        <span>Theme default</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Past Brand Partners Strip */}
              <div className="rounded-[6px] border border-hairline bg-surface p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-hairline pb-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[11.5px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={data.showPartners}
                      onChange={(e) =>
                        setData((prev) => ({
                          ...prev,
                          showPartners: e.target.checked,
                        }))
                      }
                    />
                    <span>Past Brand Partners Strip</span>
                  </label>
                  <span className="font-mono text-[10.5px] text-ink-subtle">
                    {data.partners.length} brands
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={partnerDraft}
                    onChange={(e) => setPartnerDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddPartner();
                      }
                    }}
                    placeholder="Add brand name (e.g. Notion, Vercel)..."
                    className="flex-1 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-butter"
                  />
                  <button
                    type="button"
                    onClick={handleAddPartner}
                    className="inline-flex items-center gap-1 rounded-[4px] bg-butter px-3 py-1.5 text-[12px] font-semibold text-butter-ink hover:bg-butter-hover"
                  >
                    <Plus size={13} />
                    <span>Add</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {data.partners.map((partner) => (
                    <span
                      key={partner}
                      className="inline-flex items-center gap-1.5 rounded-[4px] border border-hairline bg-canvas px-2.5 py-1 text-[11.5px] font-medium text-ink"
                    >
                      <span>{partner}</span>
                      <button
                        type="button"
                        onClick={() => handleRemovePartner(partner)}
                        aria-label={`Remove ${partner}`}
                        className="text-ink-subtle hover:text-ink"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {data.partners.length === 0 && (
                    <span className="text-[11.5px] text-ink-subtle">
                      Add past sponsors or clients to build social proof.
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Live Print-Ready 1-Page Preview */}
        <div className="lg:col-span-7 lg:sticky lg:top-6 flex flex-col items-center rounded-[6px] border border-hairline bg-surface bg-dot-grid p-5">
          <div className="mb-3.5 flex w-full flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-muted">
            <span className="font-mono">
              {dims.width} × {dims.height} px · {dims.label} · {theme.name}
            </span>
            {exportStatus ? (
              <span className="rounded bg-sage-bg px-2 py-0.5 font-mono text-[11px] text-sage">
                {exportStatus}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-mono text-ink-subtle">
                <span className="h-1.5 w-1.5 rounded-full bg-sage" />
                Live 1-Page Print Preview
              </span>
            )}
          </div>

          <div className="flex w-full max-w-[540px] items-center justify-center">
            <canvas
              ref={previewCanvasRef}
              aria-label="Creator Media Kit and Rate Card live preview"
              className="w-full rounded-[6px] border border-hairline-strong shadow-xl"
            />
          </div>

          <div className="mt-4 flex w-full items-center justify-between border-t border-hairline pt-3 text-[11px] text-ink-subtle">
            <span>Rendered locally via HTML5 Canvas &amp; PDF 1.4 writer</span>
            <span className="font-mono text-sage">0 bytes uploaded</span>
          </div>
        </div>
      </div>
    </div>
  );
}

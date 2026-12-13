"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ClipboardPaste,
  Link2,
  Plus,
  Share,
  Sparkles,
} from "lucide-react";
import type { XResourceEntry } from "@/data/x-resources";
import { isExternalHref, resolveXPostResource } from "@/lib/x-resources";
import {
  getXUnlocksServerSnapshot,
  readSavedXUnlocks,
  saveXUnlock,
  subscribeXUnlocks,
} from "@/lib/x-resource-storage";

export interface XResourceGateProps {
  creatorName: string;
  xHandle: string;
  xProfileUrl: string;
  featuredPostUrl: string;
  avatarUrl: string;
  appName: string;
  resources: readonly XResourceEntry[];
}

export function XResourceGate({
  creatorName,
  xHandle,
  xProfileUrl,
  featuredPostUrl,
  avatarUrl,
  appName,
  resources,
}: XResourceGateProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showFormOverride, setShowFormOverride] = useState(false);
  const [justPasted, setJustPasted] = useState(false);

  const savedUnlocks = useSyncExternalStore(
    subscribeXUnlocks,
    readSavedXUnlocks,
    getXUnlocksServerSnapshot
  );

  const unlockedResources = useMemo(() => {
    const byId = new Map(resources.map((entry) => [entry.statusId, entry]));
    const matched: XResourceEntry[] = [];
    for (const id of savedUnlocks.unlockedIds) {
      const entry = byId.get(id);
      if (entry) matched.push(entry);
    }
    return matched;
  }, [resources, savedUnlocks.unlockedIds]);

  const primaryUnlocked = unlockedResources[0] ?? null;
  const additionalUnlocked = unlockedResources.slice(1);
  const isUnlocked = primaryUnlocked !== null;
  const showPromptForm = !isUnlocked || showFormOverride;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const result = resolveXPostResource(url, {
      expectedHandle: xHandle,
      resources,
    });

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setError(null);
    setUrl("");
    setShowFormOverride(false);
    saveXUnlock(result.statusId, result.canonicalUrl);
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setUrl(text.trim());
        setError(null);
        setJustPasted(true);
        window.setTimeout(() => setJustPasted(false), 1600);
        inputRef.current?.focus();
      }
    } catch {
      inputRef.current?.focus();
    }
  };

  const handleOpenAnotherForm = () => {
    setShowFormOverride(true);
    setUrl("");
    setError(null);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const placeholder = `https://x.com/${xHandle}/status/...`;

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-canvas text-ink">
      {/* Subtle warm radial glow behind the hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-60"
        style={{
          background:
            "radial-gradient(640px 260px at 50% 0%, rgba(223, 132, 87, 0.14), transparent 72%)",
        }}
      />

      <main className="relative mx-auto flex min-h-screen w-full max-w-[600px] flex-col justify-between px-5 py-12 sm:px-6 sm:py-16">
        <div className="space-y-12">
          {/* Creator badge */}
          <header className="flex items-center justify-between gap-4">
            <a
              href={xProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-3 rounded-full pr-3 transition-opacity hover:opacity-90"
            >
              <div className="relative h-10 w-10 overflow-hidden rounded-full border border-hairline-strong bg-surface">
                <Image
                  src={avatarUrl}
                  alt={creatorName}
                  fill
                  sizes="40px"
                  unoptimized
                  className="object-cover"
                />
              </div>
              <div className="leading-tight">
                <p className="text-[14px] font-medium text-ink transition-colors group-hover:text-butter">
                  {creatorName}
                </p>
                <p className="font-mono text-[12px] text-ink-muted">
                  @{xHandle}
                </p>
              </div>
            </a>

            {isUnlocked ? (
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface/70 px-3 py-1.5 text-[12px] text-ink-muted transition-all hover:border-hairline-strong hover:bg-surface hover:text-ink"
              >
                <span>{appName}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <a
                href={featuredPostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-butter/35 bg-butter/10 px-3 py-1.5 text-[12px] font-medium text-butter transition-all hover:border-butter/60 hover:bg-butter/15"
              >
                <span>Go to X post</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            )}
          </header>

          {/* Unlocked View (remembered in localStorage — never asks again) */}
          {isUnlocked && !showPromptForm && primaryUnlocked && (
            <section className="space-y-6" aria-live="polite">
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sage-border bg-sage-bg px-2.5 py-1 text-[11px] font-medium tracking-wide text-sage uppercase">
                  <Sparkles className="h-3 w-3" />
                  {primaryUnlocked.badge || "Unlocked"}
                </span>
                <h1 className="tracking-display text-[32px] leading-[1.12] font-semibold text-ink sm:text-[38px]">
                  Your resource is{" "}
                  <span className="italic text-butter">ready</span>
                </h1>
                <p className="text-[15px] leading-relaxed text-ink-muted">
                  Saved in your browser — you won&apos;t need to paste the link
                  again.
                </p>
              </div>

              <div className="card-elevated border border-sage-border bg-surface p-5 sm:p-6">
                <div className="space-y-1.5">
                  <h2 className="text-[20px] font-semibold tracking-tight text-ink">
                    {primaryUnlocked.title}
                  </h2>
                  <p className="text-[14px] leading-relaxed text-ink-muted">
                    {primaryUnlocked.description}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {isExternalHref(primaryUnlocked.href) ? (
                    <a
                      href={primaryUnlocked.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-butter px-5 text-[14px] font-medium text-butter-ink transition-all hover:bg-butter-hover active:scale-[0.98]"
                    >
                      <span>
                        {primaryUnlocked.ctaLabel || "Open resource"}
                      </span>
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  ) : (
                    <Link
                      href={primaryUnlocked.href}
                      className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-butter px-5 text-[14px] font-medium text-butter-ink transition-all hover:bg-butter-hover active:scale-[0.98]"
                    >
                      <span>
                        {primaryUnlocked.ctaLabel || "Open resource"}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}

                  {savedUnlocks.lastUrl && (
                    <a
                      href={savedUnlocks.lastUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[12px] text-ink-subtle underline decoration-hairline-strong underline-offset-4 transition-colors hover:text-ink-muted"
                    >
                      View X post
                    </a>
                  )}
                </div>
              </div>

              {additionalUnlocked.length > 0 && (
                <div className="space-y-2.5">
                  <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-ink-subtle uppercase">
                    Previously unlocked
                  </p>
                  <div className="space-y-2">
                    {additionalUnlocked.map((entry) => (
                      <div
                        key={entry.statusId}
                        className="flex items-center justify-between gap-3 rounded-[10px] border border-hairline bg-surface/70 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-medium text-ink">
                            {entry.title}
                          </p>
                          <p className="truncate text-[12px] text-ink-muted">
                            {entry.description}
                          </p>
                        </div>
                        {isExternalHref(entry.href) ? (
                          <a
                            href={entry.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border border-hairline-strong bg-surface-elevated px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-butter/60 hover:text-butter"
                          >
                            <span>Open</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <Link
                            href={entry.href}
                            className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border border-hairline-strong bg-surface-elevated px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-butter/60 hover:text-butter"
                          >
                            <span>Open</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={handleOpenAnotherForm}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-muted transition-colors hover:text-ink"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Unlock another X post</span>
                </button>
              </div>
            </section>
          )}

          {/* Locked View / Paste X Post URL Gate */}
          {showPromptForm && (
            <>
              <section className="space-y-6">
                <div className="space-y-3">
                  <h1 className="tracking-display text-[34px] leading-[1.12] font-semibold text-ink sm:text-[42px]">
                    Paste the link to the post{" "}
                    <span className="italic text-butter">you came from</span>
                  </h1>
                  <p className="text-[16px] leading-relaxed text-ink-muted sm:text-[17px]">
                    and unlock the resource from it.
                  </p>
                </div>

                <form onSubmit={handleSubmit} noValidate className="space-y-3">
                  <div className="flex flex-col gap-2.5 rounded-[14px] border border-hairline-strong bg-surface p-2 shadow-[var(--shadow-card)] transition-all focus-within:border-butter/70 focus-within:ring-2 focus-within:ring-butter/20 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-2 pl-2">
                      <Link2 className="h-4 w-4 shrink-0 text-ink-subtle" />
                      <input
                        ref={inputRef}
                        type="url"
                        inputMode="url"
                        autoComplete="off"
                        spellCheck={false}
                        aria-label="Link to the X post"
                        placeholder={placeholder}
                        value={url}
                        onChange={(e) => {
                          setUrl(e.target.value);
                          if (error) setError(null);
                        }}
                        className="h-10 w-full min-w-0 bg-transparent text-[14px] text-ink placeholder:text-ink-subtle focus:outline-none"
                      />
                      {!url && (
                        <button
                          type="button"
                          onClick={handlePasteClipboard}
                          title="Paste link from clipboard"
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[8px] border border-hairline bg-surface-elevated px-2.5 py-1.5 text-[12px] text-ink-muted transition-colors hover:border-hairline-strong hover:text-ink"
                        >
                          {justPasted ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-sage" />
                              <span>Pasted</span>
                            </>
                          ) : (
                            <>
                              <ClipboardPaste className="h-3.5 w-3.5" />
                              <span>Paste</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-butter px-5 text-[14px] font-medium text-butter-ink transition-all hover:bg-butter-hover active:scale-[0.98]"
                    >
                      <span>Get resource</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <p className="text-[13px] text-ink-subtle">
                      On the post, tap the share icon, then{" "}
                      <span className="text-ink-muted">Copy link</span>.
                    </p>
                    <a
                      href={featuredPostUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-butter transition-opacity hover:opacity-85"
                    >
                      <span>Open post on X</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-[10px] border border-butter/35 bg-butter/10 px-4 py-3 text-[13px] leading-relaxed text-ink"
                    >
                      {error}
                    </div>
                  )}

                  {isUnlocked && showFormOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowFormOverride(false);
                        setError(null);
                      }}
                      className="cursor-pointer text-[12px] text-ink-muted underline decoration-hairline-strong underline-offset-4 transition-colors hover:text-ink"
                    >
                      Back to unlocked resource
                    </button>
                  )}
                </form>
              </section>

              {/* How it works */}
              <section className="space-y-4 pt-2">
                <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-ink-subtle uppercase">
                  How it works
                </p>

                <div className="rounded-[14px] border border-hairline bg-surface/70 p-4 sm:p-5">
                  {/* Mini X post mockup linking directly to the X post */}
                  <a
                    href={featuredPostUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group mb-4 block rounded-[10px] border border-hairline bg-canvas/80 p-4 transition-colors hover:border-hairline-strong"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="relative h-7 w-7 overflow-hidden rounded-full border border-hairline bg-surface">
                          <Image
                            src={avatarUrl}
                            alt=""
                            fill
                            sizes="28px"
                            unoptimized
                            className="object-cover"
                          />
                        </div>
                        <div className="flex items-baseline gap-1.5 text-[12px]">
                          <span className="font-medium text-ink">
                            {creatorName}
                          </span>
                          <span className="font-mono text-ink-subtle">
                            @{xHandle}
                          </span>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-ink-subtle transition-colors group-hover:text-butter">
                        <span>View on X</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </span>
                    </div>
                    <div className="mt-3 space-y-1.5">
                      <div className="h-2.5 w-4/5 rounded-full bg-surface-elevated" />
                      <div className="h-2.5 w-3/5 rounded-full bg-surface-elevated" />
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
                      <div className="flex items-center gap-4">
                        <span className="h-2 w-6 rounded-full bg-surface-elevated" />
                        <span className="h-2 w-6 rounded-full bg-surface-elevated" />
                        <span className="h-2 w-6 rounded-full bg-surface-elevated" />
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-butter/40 bg-butter/12 px-2.5 py-1 text-[11px] font-medium text-butter">
                        <Share className="h-3 w-3" />
                        <span>Share → Copy link</span>
                      </span>
                    </div>
                  </a>

                  <ol className="grid gap-3 sm:grid-cols-3">
                    <li className="rounded-[10px] border border-hairline bg-canvas/50 p-3">
                      <span className="font-mono text-[11px] text-butter">
                        01
                      </span>
                      <p className="mt-1 text-[13px] font-medium text-ink">
                        Open the X post
                      </p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-ink-muted">
                        Go to the post on X where the resource was shared.
                      </p>
                    </li>
                    <li className="rounded-[10px] border border-hairline bg-canvas/50 p-3">
                      <span className="font-mono text-[11px] text-butter">
                        02
                      </span>
                      <p className="mt-1 text-[13px] font-medium text-ink">
                        Copy the link
                      </p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-ink-muted">
                        Tap the share icon on the post, then choose Copy link.
                      </p>
                    </li>
                    <li className="rounded-[10px] border border-hairline bg-canvas/50 p-3">
                      <span className="font-mono text-[11px] text-butter">
                        03
                      </span>
                      <p className="mt-1 text-[13px] font-medium text-ink">
                        Paste once & unlock
                      </p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-ink-muted">
                        Paste it above — saved locally so you won&apos;t be
                        asked again.
                      </p>
                    </li>
                  </ol>
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="mt-14 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-hairline pt-6 text-[13px] text-ink-muted">
          <span>
            More free stuff on{" "}
            <a
              href={xProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-ink underline decoration-hairline-strong underline-offset-4 transition-colors hover:text-butter"
            >
              my X
            </a>
          </span>
          {isUnlocked && (
            <>
              <span aria-hidden="true" className="text-ink-subtle">
                ·
              </span>
              <Link
                href="/"
                className="text-ink-muted transition-colors hover:text-ink"
              >
                Browse all {appName} tools
              </Link>
            </>
          )}
        </footer>
      </main>
    </div>
  );
}

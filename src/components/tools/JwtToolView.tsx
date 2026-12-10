"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, CheckCircle2, Copy } from "lucide-react";
import { decodeJwtLocally } from "@/lib/dev-tools";
import type { IncomingPayload } from "@/types/workbench";

const SAMPLE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzAxSjhYSzJQIiwibmFtZSI6IkxvY2FsS2l0IERldiIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc5NjAwMDAwMCwiZXhwIjoxODk2MDAwMDAwfQ.local-signature-not-verified-offline";

interface JwtToolViewProps {
  incomingPayload: IncomingPayload | null;
  onRunComplete: () => void;
}

export function JwtToolView({
  incomingPayload,
  onRunComplete,
}: JwtToolViewProps) {
  const [token, setToken] = useState(SAMPLE_JWT);
  const [copiedBlock, setCopiedBlock] = useState<string | null>(null);

  useEffect(() => {
    if (incomingPayload?.kind === "text" && incomingPayload.text) {
      setToken(incomingPayload.text);
      onRunComplete();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingPayload]);

  const decoded = useMemo(() => decodeJwtLocally(token), [token]);

  const copyJson = async (label: string, obj: unknown) => {
    await navigator.clipboard.writeText(JSON.stringify(obj, null, 2));
    setCopiedBlock(label);
    setTimeout(() => setCopiedBlock(null), 1500);
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-5 px-5 py-7 lg:px-9">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-[24px] font-bold tracking-display text-ink">
            JWT Inspector
          </h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Decode Base64URL headers and payload claims completely offline —
            never paste bearer tokens into third-party servers.
          </p>
        </div>

        {decoded.ok && typeof decoded.isExpired === "boolean" && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] ${
              decoded.isExpired
                ? "border-red-400/30 bg-red-500/10 text-red-300"
                : "border-sage-border bg-sage-bg text-sage"
            }`}
          >
            {decoded.isExpired ? (
              <AlertCircle size={12} />
            ) : (
              <CheckCircle2 size={12} />
            )}
            <span>
              {decoded.isExpired ? "Expired" : "Active"} · {decoded.expiresAt}
            </span>
          </span>
        )}
      </div>

      {/* Token Input */}
      <div className="overflow-hidden rounded-[10px] border border-hairline bg-surface">
        <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 text-[11px] text-ink-muted">
          <span className="font-mono">ENCODED TOKEN</span>
          <button
            type="button"
            onClick={() => setToken("")}
            className="font-mono hover:text-ink"
          >
            Clear
          </button>
        </div>
        <textarea
          value={token}
          onChange={(e) => setToken(e.target.value)}
          spellCheck={false}
          placeholder="Paste a JWT (with or without Bearer prefix)..."
          className="h-28 w-full resize-none bg-canvas p-3.5 font-mono text-[12px] leading-[1.6] text-butter outline-none"
        />
      </div>

      {!decoded.ok ? (
        <div className="rounded-[10px] border border-hairline bg-surface px-4 py-6 text-[13px] text-ink-muted">
          {decoded.error}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Header */}
          <div className="overflow-hidden rounded-[10px] border border-hairline bg-surface">
            <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 text-[11px]">
              <span className="font-mono text-ink-muted">HEADER</span>
              <button
                type="button"
                onClick={() => copyJson("header", decoded.header)}
                className="inline-flex items-center gap-1 font-mono text-ink-muted hover:text-ink"
              >
                {copiedBlock === "header" ? (
                  <Check size={11} className="text-sage" />
                ) : (
                  <Copy size={11} />
                )}
                <span>{copiedBlock === "header" ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <pre className="h-[260px] overflow-auto bg-canvas p-4 font-mono text-[12.5px] leading-[1.6] text-ink">
              {JSON.stringify(decoded.header, null, 2)}
            </pre>
          </div>

          {/* Payload */}
          <div className="overflow-hidden rounded-[10px] border border-hairline bg-surface">
            <div className="flex items-center justify-between border-b border-hairline px-3.5 py-2 text-[11px]">
              <span className="font-mono text-ink-muted">PAYLOAD CLAIMS</span>
              <button
                type="button"
                onClick={() => copyJson("payload", decoded.payload)}
                className="inline-flex items-center gap-1 font-mono text-ink-muted hover:text-ink"
              >
                {copiedBlock === "payload" ? (
                  <Check size={11} className="text-sage" />
                ) : (
                  <Copy size={11} />
                )}
                <span>{copiedBlock === "payload" ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <pre className="h-[260px] overflow-auto bg-canvas p-4 font-mono text-[12.5px] leading-[1.6] text-ink">
              {JSON.stringify(decoded.payload, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

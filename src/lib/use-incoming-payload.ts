import { useEffect, useEffectEvent } from "react";
import type { IncomingPayload } from "@/types/workbench";

export function useIncomingPayload(
  payload: IncomingPayload | null | undefined,
  load: (payload: IncomingPayload) => void | Promise<void>
) {
  const loadPayload = useEffectEvent(load);

  useEffect(() => {
    if (!payload) return;
    let cancelled = false;
    // Let a discarded mount clean up before starting its file import.
    queueMicrotask(() => {
      if (!cancelled) void loadPayload(payload);
    });
    return () => { cancelled = true; };
  }, [payload]);
}

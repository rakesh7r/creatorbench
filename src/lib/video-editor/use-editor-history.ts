"use client";

import { useCallback, useState } from "react";

export type HistoryUpdater<T> = T | ((previous: T) => T);

interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export interface EditorHistoryResult<T> {
  state: T;
  /**
   * Replaces the current state without pushing a new undo snapshot.
   * Useful for high-frequency updates (such as scrubbing or dragging)
   * after an initial snapshot has been recorded.
   */
  setState: (next: HistoryUpdater<T>) => void;
  /**
   * Pushes the current state onto the undo stack (capped at `maxHistory`)
   * and optionally transitions to a new state while clearing the redo stack.
   */
  pushSnapshot: (next?: HistoryUpdater<T>) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  reset: (nextState: T) => void;
}

function resolveUpdater<T>(updater: HistoryUpdater<T>, previous: T): T {
  return typeof updater === "function"
    ? (updater as (prev: T) => T)(previous)
    : updater;
}

function clampHistory(entries: readonly unknown[], limit: number): number {
  return Math.max(0, entries.length - limit);
}

/**
 * Decoupled undo/redo history hook for timeline, zoom, and subtitle edits.
 */
export function useEditorHistory<T>(
  initialState: T,
  maxHistory = 50,
): EditorHistoryResult<T> {
  const safeLimit = Math.max(1, Math.floor(maxHistory));

  const [stack, setStack] = useState<HistoryStack<T>>(() => ({
    past: [],
    present: initialState,
    future: [],
  }));

  const setState = useCallback((next: HistoryUpdater<T>) => {
    setStack((current) => {
      const resolved = resolveUpdater(next, current.present);
      if (Object.is(resolved, current.present)) {
        return current;
      }
      return {
        ...current,
        present: resolved,
      };
    });
  }, []);

  const pushSnapshot = useCallback(
    (next?: HistoryUpdater<T>) => {
      setStack((current) => {
        if (next === undefined) {
          const nextPast = [...current.past, current.present];
          const trimStart = clampHistory(nextPast, safeLimit);
          return {
            past: trimStart > 0 ? nextPast.slice(trimStart) : nextPast,
            present: current.present,
            future: [],
          };
        }

        const resolved = resolveUpdater(next, current.present);
        if (Object.is(resolved, current.present)) {
          return current;
        }

        const nextPast = [...current.past, current.present];
        const trimStart = clampHistory(nextPast, safeLimit);
        return {
          past: trimStart > 0 ? nextPast.slice(trimStart) : nextPast,
          present: resolved,
          future: [],
        };
      });
    },
    [safeLimit],
  );

  const undo = useCallback(() => {
    setStack((current) => {
      if (current.past.length === 0) return current;
      const previous = current.past[current.past.length - 1];
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setStack((current) => {
      if (current.future.length === 0) return current;
      const [next, ...remainingFuture] = current.future;
      const nextPast = [...current.past, current.present];
      const trimStart = clampHistory(nextPast, safeLimit);
      return {
        past: trimStart > 0 ? nextPast.slice(trimStart) : nextPast,
        present: next,
        future: remainingFuture,
      };
    });
  }, [safeLimit]);

  const reset = useCallback((nextState: T) => {
    setStack({
      past: [],
      present: nextState,
      future: [],
    });
  }, []);

  return {
    state: stack.present,
    setState,
    pushSnapshot,
    undo,
    redo,
    canUndo: stack.past.length > 0,
    canRedo: stack.future.length > 0,
    reset,
  };
}

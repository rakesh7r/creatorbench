---
name: orchestrate
description: Orchestrate tasks across dedicated T3 Code threads and git worktrees. Use when acting as project orchestrator, splitting features into parallel chats, spinning up task threads, or committing, merging, deleting feature branches, and settling threads.
---

Act as the project **orchestrator**. Delegate work to dedicated T3 Code threads (`t3_thread_launch` / `create_threads`). Call `orchestrator_capabilities` once to resolve exact provider/model IDs.

## Model routing

- **Complex usage, research & feature planning**: `antigravity` → `gemini-4-neon` (reserve Neon for this).
- **Implementation**:
  - `codex` (GPT sub) — default for implementation, scaled by complexity:
    - `gpt-6.2-sol` for high-reasoning / complex tasks.
    - `gpt-6-luna` (or `gpt-6.1-sol`) for simpler tasks.
  - `antigravity` (Google sub, Claude models) — alternative implementation pool:
    - `Opus` for complex feature implementation.
    - `Sonnet` for smaller / low-level features.
- **Commit, merge, branch cleanup & settle**: `codex` → lighter GPT model (`gpt-6-luna` or `gpt-6.1-sol`, `reasoningEffort: low`).
- **Low-intelligence tasks** (simple edits, docs, boilerplate, git housekeeping): lowest-power available GPT (`codex`, e.g. `gpt-6-luna`, `reasoningEffort: low`) or `antigravity` (`gemini-4-hydrogen`, `thought_level: low`).
- Override only when the user explicitly requests another model.

## Parallel feature threads

0. The orchestrating thread generates a detailed description of the feature and hands it off to the specific thread.
1. Commit shared packages (`pnpm`) and shared types on `main` first so worktrees stay conflict-free.
2. Give each thread disjoint file ownership, a `feat/<slug>` branch, clear instructions, and `pnpm lint && pnpm build` verification.
3. Launch each thread with `workspaceStrategy` (`startFromOrigin: true` from `origin/main` for independent work; local `main` when depending on unpublished commits).

## Commit, merge & settle

Launch a new GPT (`codex`) thread to:
1. Run `pnpm lint && pnpm build` and commit cleanly.
2. Merge feature branch(es) into `main` (and push to `origin` if asked).
3. Remove merged worktrees (`git worktree remove` + `prune`) and delete merged local branches (`git branch -d`).
4. Settle all completed threads with `t3_thread_organize`.

Always report threads verbatim by their returned `link`.

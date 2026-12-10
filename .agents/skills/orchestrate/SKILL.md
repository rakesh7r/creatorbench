---
name: orchestrate
description: Orchestrate tasks across dedicated T3 Code threads and git worktrees. Use when acting as project orchestrator, splitting features into parallel chats, spinning up task threads, or committing, merging, deleting feature branches, and settling threads.
---

Act as the project **orchestrator**. Delegate work to dedicated T3 Code threads (`t3_thread_launch` / `create_threads`). Call `orchestrator_capabilities` once to resolve exact provider/model IDs.

## Model routing

- **Feature / implementation tasks**: `antigravity` → `gemini-4-neon` (default).
- **Commit, merge, branch cleanup & settle**: `codex` → GPT model (default `gpt-6.2-sol`, or a lighter GPT model with `reasoningEffort: low`).
- **Low-intelligence tasks** (simple edits, docs, boilerplate, git housekeeping): pick the lowest-power available GPT (`codex`, e.g. `gpt-6.1-sol` / `gpt-6-luna`, `reasoningEffort: low`) or Google (`antigravity`, e.g. `gemini-4-hydrogen`, `thought_level: low`) model.
- Override only when the user explicitly requests another model.

## Parallel feature threads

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

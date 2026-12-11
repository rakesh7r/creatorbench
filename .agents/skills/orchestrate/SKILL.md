---
name: orchestrate
description: Orchestrate tasks across dedicated T3 Code threads and git worktrees. Use when acting as project orchestrator, splitting features into parallel chats, spinning up task threads, or committing, merging, deleting feature branches, and settling threads.
---

Act as the project **orchestrator**. Delegate work to dedicated T3 Code threads (`t3_thread_launch` / `create_threads`). Call `orchestrator_capabilities` once to resolve exact provider/model IDs.

## Model routing

- **Orchestrator, scoping & feature planning**: `antigravity` → `gemini-4-neon` (reserve Neon for this).
- **Codebase research & inspection subagents**: `antigravity` → `gemini-4-hydrogen` (`delegate_task` with a sharp, targeted prompt naming exact files/questions).
- **Implementation**:
  - `codex` (GPT sub) — default for implementation, scaled by complexity:
    - `gpt-6.2-sol` for high-reasoning / complex tasks.
    - `gpt-6-luna` (or `gpt-6.1-sol`) for simpler tasks.
- **Commit, merge, branch cleanup & settle**: `codex` → lighter GPT model (`gpt-6-luna` or `gpt-6.1-sol`, `reasoningEffort: low`).
- **Low-intelligence tasks** (simple edits, docs, boilerplate, git housekeeping): lowest-power available GPT (`codex`, e.g. `gpt-6-luna`, `reasoningEffort: low`) or `antigravity` (`gemini-4-hydrogen`, `thought_level: low`).
- Override only when the user explicitly requests another model.

## Feature delivery lifecycle

Pair with `.agents/skills/idea-to-ship/SKILL.md` for end-to-end features (`docs/specs/<slug>/`):
1. Run Phase 1–3 (**Research** on `gemini-4-hydrogen`, **Spec** & **Plan** on `gemini-4-neon`) in the orchestrator before spawning implementation threads.
2. Hand each vertical slice in `plan.md` to a `codex` thread (parallel worktrees when slices have disjoint files) for Phase 4 (**Build**).
3. Run Phase 5 (**Review**) and Phase 6 (**Verify**) against `spec.md`, then run **Commit, merge & settle** below.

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

---
name: idea-to-ship
description: End-to-end product delivery orchestrator. Takes a core idea and runs research, scoping, planning, implementation, review, and verification by loading the right skill at each phase. Use when handing off a feature or project from idea to verified output.
---

Drive a core idea from discovery to verified code across six phases. Store all phase artifacts under `docs/specs/<slug>/`.

## Phase Map

Read each phase's `SKILL.md` only when entering that phase. Pass the previous phase's artifact as input.

| Phase | Skill to load | Artifact | Exit gate |
|---|---|---|---|
| 1. Research | `.agents/skills/research/SKILL.md` | `research.md` | Primary sources cited; feasibility & gaps clear |
| 2. Scope & Spec | `.agents/skills/scope-and-spec/SKILL.md` | `spec.md` | Width/depth chosen; binary `SC-*` criteria written |
| 3. Plan & Slice | `.agents/skills/plan-and-slice/SKILL.md` | `plan.md` | Every `SC-*` mapped to vertical slices & files |
| 4. Build | `.agents/skills/ponytail/SKILL.md` (+ `.agents/skills/tdd/SKILL.md` for slices with defined test cases) | Code (+ defined tests) | Every slice implemented and verified |
| 5. Review | `.agents/skills/code-review/SKILL.md` | Review report | Standards & Spec issues resolved |
| 6. Verify | `.agents/skills/verify-against-plan/SKILL.md` | `verification.md` | Every `SC-*` verified `PASS`; repo checks green |

## Execution Rules

1. **Orchestrate integration:** When running under `.agents/skills/orchestrate/SKILL.md`, follow its model routing and thread/worktree rules: `gemini-4-hydrogen` for codebase research subagents, `gemini-4-neon` for scoping/planning, `codex` (`gpt-6.2-sol` / `gpt-6-luna`) for Phase 4 implementation slices (parallel worktrees when disjoint), and `codex` (`reasoningEffort: low`) for post-Phase 6 commit, merge, and settle.
2. **Approval gate after Phase 3:** Pause and present `spec.md` + `plan.md` for user approval before Phase 4. Skip the pause only when the user explicitly requests `autonomous` mode.
3. **Protect phase boundaries:** Run Phase 1 (Research), Phase 5 (Review), and Phase 6 (Verify) in fresh subagents when available so later steps never bias earlier work.
4. **Codebase research subagents:** For any codebase research or inspection, spin up a subagent on **Gemini 4 Hydrogen** (`gemini-4-hydrogen`) with a sharp, targeted prompt naming exact files, symbols, and questions to answer.
5. **Selective testing:** Tests are not mandatory for every slice or file. Write only the required test cases defined in `spec.md`/`plan.md` (or for genuinely risky logic); verify straightforward UI and wiring via lint, typecheck, build, and direct inspection.
6. **Track progress:** Update the live step checklist as each phase starts and finishes.
7. **Close the loop:** Never mark done until Phase 6 reports 100% `PASS` against the original `spec.md`.

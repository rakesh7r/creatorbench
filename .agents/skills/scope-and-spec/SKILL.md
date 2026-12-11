---
name: scope-and-spec
description: Turn a core idea and optional research into a crisp product spec with a width-vs-depth decision, feature boundaries, and binary success criteria. Use when defining what to build and what done looks like.
---

Convert a raw idea (plus `research.md` if present) into `docs/specs/<slug>/spec.md`.

## Steps

1. **Frame the problem:** State the target user, core job-to-be-done, and why existing options fall short in 3–5 lines.
2. **Decide width vs. depth:** Pick one posture and justify it in 1–2 lines:
   - **Deep vertical:** One flagship capability pushed to production polish.
   - **Wide foundation:** Shared shell, design system, or catalog structure across many items.
   - **Phased:** Lock Phase 1 tightly and list Phase 2+ as explicit follow-ups.
3. **Define features & non-goals:** List the exact in-scope capabilities and an explicit **Non-Goals** list to prevent drift.
4. **Write Success Criteria:** Number every requirement `SC-1`, `SC-2`, ... as a binary, observable check covering behavior, UX/visuals, edge cases, and performance. Call out required test cases only for critical logic or tricky invariants where automated coverage is genuinely needed.

## Completion Criterion

`docs/specs/<slug>/spec.md` exists, every in-scope feature maps to at least one binary `SC-*` check, and non-goals are explicit.

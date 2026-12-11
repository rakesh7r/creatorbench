---
name: verify-against-plan
description: Verify the built implementation line-by-line against every success criterion in the original spec and plan, then fix any gaps until 100% green. Use at the end of implementation to confirm nothing was missed.
---

Audit the finished work against `docs/specs/<slug>/spec.md` and `plan.md`, and write `docs/specs/<slug>/verification.md`.

## Steps

1. **Load the ground truth:** Read every `SC-*` criterion in `spec.md` and every slice in `plan.md`.
2. **Run repo checks:** Execute the repo's configured typecheck, lint, production build, and any existing or defined tests. Record exact outcomes. Tests are only required where defined in `spec.md`/`plan.md`—do not fail or add extra tests for uncovered straightforward code.
3. **Audit every criterion:** For each `SC-*`, verify it directly against the code, build/runtime behavior, or defined tests. Record a table in `verification.md`:
   `| ID | Criterion | Evidence | Status (PASS/FAIL) |`
4. **Close every gap:** If any row is `FAIL` or any check fails, fix the root cause, re-run checks, and update `verification.md` until every row is `PASS`.

## Completion Criterion

`docs/specs/<slug>/verification.md` accounts for every `SC-*` in `spec.md` with concrete evidence, every row is `PASS`, and all repo checks exit 0.

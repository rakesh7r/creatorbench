---
name: plan-and-slice
description: Turn a product spec into an ordered, verifiable implementation plan made of vertical slices, file maps, and module contracts. Use after scoping and before writing code.
---

Convert `docs/specs/<slug>/spec.md` into `docs/specs/<slug>/plan.md`.

## Steps

1. **Inspect the codebase:** Spin up a subagent on **Gemini 4 Hydrogen** (`gemini-4-hydrogen`) with a sharp prompt naming exact directories/questions to locate existing patterns, conventions, and touchpoints the spec interacts with.
2. **Design module seams:** When adding new modules or shared abstractions, read `.agents/skills/codebase-design/SKILL.md` first and define clean interfaces before implementation details.
3. **Break into vertical slices:** Order work into small, independently verifiable slices (`Slice 1`, `Slice 2`, ...). Each slice lists:
   - Covered `SC-*` IDs
   - Exact files to create or modify
   - Data / state / prop contracts
   - Verification check (lint/build, runtime check, or a targeted test only for required/high-risk logic)
4. **Pin global checks:** List the repo's exact lint, typecheck, and build commands (plus the test command when existing or planned test cases apply) to run before shipping.

## Completion Criterion

`docs/specs/<slug>/plan.md` exists, every `SC-*` from `spec.md` is assigned to a slice, and every slice names its exact files and verification check.

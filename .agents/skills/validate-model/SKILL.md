---
name: validate-model
description: Audit geometry and colliders against evidence
---

# Audit geometry and colliders against evidence

Read [project conventions](../../../docs/modeling/conventions.md).

Run pnpm validate:model and inspect src/core/model.ts checks. Compare measured endpoints and sums to docs/rooms. Inspect every layer in isolation from above and below for missing faces, z-fighting and duplicate openings. Toggle Inspect collision lines and compare swept volumes at both limits.

Passing schema checks alone misses intersections. Finish by adding regression cases for defects or logging unresolved residuals.

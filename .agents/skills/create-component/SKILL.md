---
name: create-component
description: Add a parametric fixture or furniture generator
---

Read [project conventions](../../../docs/architecture/component-system.md).

Everyday furniture is one entry in src/components/catalog.ts. Otherwise add a pure factory in src/components/kit.ts with explicit dimensions, material and local pivot. Generate separate moving parts and mark trim non-solid. Instantiate at zero and quarter-turn, test extents and colliderPose.

Avoid world offsets. Finish after validating minimum dimensions and both movement endpoints.

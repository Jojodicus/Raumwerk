---
name: visual-review
description: Capture deterministic desktop and mobile views
---

# Capture deterministic desktop and mobile views

Read [project conventions](../../../docs/architecture/overview.md).

Run pnpm test:e2e and open test-results/orbit.png, top.png and mobile.png locally. Compare with prior captures at equal viewport, initial state and src/rendering/view.ts preset. Check joins, texture repeats, light changes, occlusion and clipping at narrow widths.

Avoid stale local storage and committing captures. Finish by recording viewport and any visible differences in docs/status/current.md.

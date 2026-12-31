---
name: visual-review
description: Capture deterministic desktop and mobile views
---

Read [project conventions](../../../docs/architecture/overview.md).

Run pnpm test:e2e and open test-results/orbit.png, top.png and mobile.png. Capture a private home from pnpm dev:private. Compare with prior captures at equal viewport, initial state and src/app/camera.ts framing. Check joins, texture repeats, light changes, occlusion and clipping at narrow widths.

Avoid stale local storage. Never commit captures. Report viewport and visible differences.

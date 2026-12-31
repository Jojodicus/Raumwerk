---
name: validate-model
description: Audit geometry and colliders against evidence
---

Run `pnpm check:home`. It checks your own home, or the demo without one. Each message names the place and the fix.

It cannot see wrong measurements, sloped or rounded parts, or heights. Compare sizes with measurements.md. View each room alone from above and in Walk. Open every door. With `?dev` in the address compare the collision lines.

Add a test for every defect it missed, and log unresolved differences.

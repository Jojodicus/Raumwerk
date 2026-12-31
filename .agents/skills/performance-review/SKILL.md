---
name: performance-review
description: Profile rendering and fixed physics cost
---

Read [project conventions](../../../docs/systems/physics.md).

Open the app with `?dev` and turn on frame statistics under Show. Sample a still view and a repeatable doorway crossing after warmup. Record FPS, frame time, draw calls, triangles, bodies, geometries and textures. Profile world.step and allocations. Repeat on a phone.

Do not equate headless timing with hardware. Finish with device, pixel ratio and before/after samples.

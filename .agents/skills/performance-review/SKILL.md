---
name: performance-review
description: Profile rendering and fixed physics cost
---

# Profile rendering and fixed physics cost

Read [project conventions](../../../docs/systems/physics.md).

Open Project then Performance. Sample a stationary preset and a repeatable doorway crossing after warmup. Record FPS, frame time, draw calls, triangles, bodies, geometries and textures. Profile world.step and allocations in browser Performance and Memory. Estimate RGBA texture bytes from dimensions times four plus mipmaps. Repeat on phone with shadows off.

Do not equate headless timing with hardware. Finish with device, pixel ratio and before/after samples.

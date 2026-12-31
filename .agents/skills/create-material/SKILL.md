---
name: create-material
description: Add a physically based finish with metric UVs
---

# Add a physically based finish with metric UVs

Read [project conventions](../../../docs/modeling/materials.md).

Use src/rendering/parquet.ts as a scale example. Set sRGB only on color maps, specify repeat per face from metres, cache shared finishes in view.ts and add disposal. Expose a variant in src/index.html if editable.

Avoid private textures and stretching across seams. Finish with two different-sized surfaces checked at orbit and eye height and a GLB inspection.

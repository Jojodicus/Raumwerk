---
name: reconstruct-scan
description: Extract clean local geometry from private scans
---

# Extract clean local geometry from private scans

Read [project conventions](../../../docs/modeling/coordinates.md).

Use node scripts/scan.mjs references/scans/room.glb locally for primitive inventory. Inspect world transforms before using accessor bounds. In a local viewer fit the floor plane, rotate its normal to +Y, translate a documented corner to zero and align a wall to X. Verify units against two independent measured spans. For point clouds reject outliers and fit vertical planes from slices at multiple heights. Intersect planes for corners, compare sill and lintel edges to plans and photos, then encode clean parts in src/rooms.

Avoid scaling from perspective photos or publishing meshes. Finish with transform, controls, residuals and occlusions in docs/rooms, or under references for private rooms.

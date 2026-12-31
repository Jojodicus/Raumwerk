---
name: integrate-room
description: Connect room openings and assign shared geometry
---

# Connect room openings and assign shared geometry

Read [project conventions](../../../docs/architecture/room-interface.md).

Choose owner and receiver in src/rooms/assembly.ts. Compare clear opening, wall depth and sill levels. Use align and transform to test coincident centres and opposing normals. Inspect top view for overlaps, then walk both directions.

Do not leave duplicate slabs or door leaves. Finish with a closed-door stop and an open crossing test.

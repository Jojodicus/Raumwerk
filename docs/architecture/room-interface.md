# Rooms

[build.ts](../../src/rooms/build.ts) makes rectangular rooms from their sizes. This page is for rooms made by hand.

See [types](../../src/core/model.ts) and [assembly](../../src/rooms/assembly.ts). A Room factory returns metadata, measures, local items, ports, network links, references and unknowns. Each item carries layer, finish per part, collision flags and optional action, limit or light power.

Port p is the bottom centre on the wall midplane, p.y equals sill. Width and height describe the structural opening before trim. align maps a room to a placed port using opposite outward normals and coincident thresholds. Set `to: "room/port"` on one side of each opening. The first room sits at the origin, the rest follow, and rings of rooms must close within 2 mm. Two rooms without `to` join through their first ports. Only the owner provides the wall, floor infill, opening, trim and leaf. The receiver leaves that edge empty. Inspect non-owner rooms in context to see shared geometry.

For sloped ceilings pass wallRun a profile of [x, height] points and set `topEnd` for a slanted window head. `prism` and `slab` build other outlines. Solid ones must be convex. Turn a slab with `tilt` for the ceiling itself. IDs starting with floor decide which room you stand in.

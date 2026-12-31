---
name: create-room
description: Build a home or a room, from one rough sentence or from measurements
---

Run `pnpm workspace` once. Edit references/apartment/model/project.ts, a placeholder made of one `home({...})`. [build.ts](../../../src/rooms/build.ts) lists every field, [catalog.ts](../../../src/components/catalog.ts) the furniture. It makes walls, floors, ceilings, doors, windows, lamps and switches.

- **From a sentence:** build first. Choose sizes that add up, give every room a door and basic furniture, living rooms and bedrooms a window. State your assumptions, then ask only for the measurements that matter: width, depth and height, and doors and windows with the distance to the nearest corner.
- **From measurements:** correct the number, name it in `measured` and record it in measurements.md.
- **L-shaped:** two rooms and a door with `open: true` across the full width and height.
- **Sloped ceilings, angled walls and fixtures:** add parts through `items`, or see [integrate-room](../integrate-room/SKILL.md).

Run `pnpm check:home`, open `pnpm dev:private` and look at Plan, 3D and Walk.

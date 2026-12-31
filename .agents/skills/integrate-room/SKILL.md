---
name: integrate-room
description: Join a hand-made room to a home
---

Read [rooms](../../../docs/architecture/room-interface.md). Rooms from `home()` join by themselves.

Give the built neighbour a door in the outer wall, `doors: ["top"]`. It owns wall, frame and leaf. Copy its port `to-top` into the new room with `owner: false`, `to: "hall/to-top"`, the opposite yaw and its own local position. Leave that wall out of the new room. Add the room to `rooms` of the project.

Finish with `pnpm check:home`, then walk through in both directions.

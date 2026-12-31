---
name: create-room
description: Build a local room from measured references
---

# Build a local room from measured references

Read [project conventions](../../../docs/architecture/room-interface.md).

For real homes run pnpm workspace, copy [room.ts](room.ts) into references/apartment/model, keep its import prefix and export it from project.ts there. For synthetic rooms use src/rooms and the prefix ../. Fill out a copy of [the room sheet](../../../docs/rooms/template.md). Inventory evidence and record local origin before deriving walls from measures. Add ports and links, then test validate(room) in isolation.

Do not clone demo dimensions. Finish when every span has provenance and the isolated view agrees with reference endpoints.

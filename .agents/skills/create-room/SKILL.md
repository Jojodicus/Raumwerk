---
name: create-room
description: Build a local room from measured references
---

# Build a local room from measured references

Read [project conventions](../../../docs/architecture/room-interface.md).

Copy [room.ts](room.ts) into src/rooms under a new ID, change the import prefix from ../../../src/ to ../ and fill out a copy of [the room sheet](../../../docs/rooms/template.md). Inventory evidence and record local origin before deriving walls from measures. Add ports and links, then test validate(room) in isolation.

Do not clone demo dimensions. Finish when every span has provenance and the isolated view agrees with reference endpoints.

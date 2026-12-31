# Components

[Kit](../../src/components/kit.ts) factories return Item or Part data. Size is full XYZ extent. Offsets point from item pivot to part centre. A part can use a cylinder instead of a box. Tilt rotates a part around local Z before item yaw, including its collider. Moving leaves and drawers each have an ID separate from their supporting case. Use stable room/item keys and never array indexes. Related pieces requiring coordinated edits should remain fixed until parent transforms are supported.

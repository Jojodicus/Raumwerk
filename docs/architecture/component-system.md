# Components

[Kit](../../src/components/kit.ts) factories return Item or Part data. Size is full XYZ extent. Offsets point from item pivot to part centre. A part can use a cylinder instead of a box. Doors take a color, fittings, grooves and handle height. `swing: "both"` lets a door open to either side. In Walk it opens away from the viewer. Tilt rotates a part around local Z before item yaw, including its collider. Moving leaves and drawers each have an ID separate from their supporting case. Use stable room/item keys and never array indexes.

[Catalog](../../src/components/catalog.ts) furniture needs one entry: key, name and parts, with the back towards -Z.

Furniture, lighting and decoration default to movable even for imported items. Keep building hardware in its appropriate fixed layer. Give deliberately fixed furnishings a `fixedReason`. Use `canEdit` throughout selection, persistence, rendering and physics.

Give a piece that stands for a real one its `product`: shop link, price in euros for one piece and the day the price was `seen`. [costs.ts](../../src/core/costs.ts) adds them up by room. Every chair of a set carries the product, guest seats are not counted twice and parts such as drawers need none.

Set a drawer’s `parent` to its editable case ID. The drawer keeps its own action. Selecting the drawer selects and moves the entire case. Extension leaves and seats use `extension.table`. Test with the parent moved, rotated and resized. Verify the closed and open states, undo and reload. Check the same expectation in comparable assemblies and in an existing layout.

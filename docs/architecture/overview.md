# Client boundaries

Vite serves src. app/main.ts coordinates a single render loop, switches modes and samples diagnostics. app/input.ts routes walking input while OrbitControls owns the orbit camera. app/editor.ts changes validated snapshots. rooms/assembly.ts places pure factories from rooms/demo.ts. rendering/entities.ts projects each item into a Three group and separate physics handles. No reverse synchronization from meshes to definitions.

The initial orbit targets (4.1, 0.85, 2). The plan looks down from (4.1, 14, 2). Walking starts at X 2.95, Z 2 looking along +X. Use tests/app.spec.ts for fresh-state captures. The viewport cuts away outer walls facing the orbit camera and hides ceilings outside walking mode. GLB includes hidden parts.

gestures.ts routes picking, measurement and drag previews. A release commits one room-local edit. notes.ts records observations separately from dimensions. scan.ts loads GLB in a separate dialog and blocks external resource URLs. The project remains available when the preview closes.

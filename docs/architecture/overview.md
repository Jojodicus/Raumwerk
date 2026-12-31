# Client boundaries

Vite serves src. app/main.ts coordinates a single render loop, switches modes and samples diagnostics. It redraws only after input or a change, so code that alters the scene later must call wake. app/input.ts routes walking input while OrbitControls owns the orbit camera. app/editor.ts changes validated snapshots. rooms/assembly.ts places the one or two rooms exported by `#project`, by default rooms/project.ts with factories from rooms/demo.ts. rendering/entities.ts projects each item into a Three group and separate physics handles. No reverse synchronization from meshes to definitions.

`pnpm dev:private` runs Vite in private mode. [private.ts](../../scripts/private.ts) maps `#project` to the ignored references/apartment/model/project.ts, or to another folder named by `RAUMWERK_PROJECT`. Only the model folder is served, so keep raw evidence outside it. Private builds go to references/build. A [Project](../../src/core/model.ts) sets title, one or two rooms, walking start, overview focus and its own storage key. `pnpm workspace` copies [the starter](../../templates/home/model/project.ts) and never overwrites a project.

In the demo the initial orbit targets (4.1, 0.85, 2). The plan looks down from (4.1, 14, 2). Walking starts at X 2.95, Z 2 looking along +X. Use tests/app.spec.ts for fresh-state captures. The viewport cuts away outer walls facing the orbit camera and hides ceilings outside walking mode. GLB includes hidden parts.

gestures.ts routes picking, measurement and drag previews. A release commits one room-local edit. notes.ts records observations separately from dimensions. scan.ts loads GLB in a separate dialog and blocks external resource URLs. The project remains available when the preview closes.

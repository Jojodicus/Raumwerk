# Your first room

## 1. Try a layout

Follow the [quick start](../README.md). In **Plan**, drag furniture or select it to enter a position in metres. The first move creates a draft. Switch layouts at the top. Undo with Ctrl/Cmd+Z. Drag empty space to orbit, scroll or pinch to zoom. Drag empty space in Floor plan to pan. Pick a room to focus it. Explore always restores all rooms and layers.

**Explore** with WASD, click for mouse look, E to interact and Escape to release the mouse. On phones use the left pad, swipe elsewhere to look and tap an action. **Inspect** shows object details, connections and optional colliders.

## 2. Bring a scan

1. Try Scaniverse or a scanner that can export a textured **mesh**. Walk slowly around one room, overlap views and include the door frame, corners, floor and ceiling. Avoid faces, paperwork and reflections.
2. Choose mesh capture and a local **GLB** export where available. Skip public sharing. [Niantic's capture formats](https://www.nianticspatial.com/products/capture) distinguish GLB mesh exports from SPZ and PLY splats. Controls vary by version.
3. Choose **Project → Open scan**. Select a self-contained uncompressed GLB. Drag or pinch to check coverage. Bounds can include stray geometry. This preview is temporary and separate from the planner.
4. Run `pnpm workspace` in your local checkout. It creates a private one-room project. `pnpm dev:private` opens it. Put a copy in `references/scans/room.glb`. Record two independent spans, ceiling height and opening offsets with their exact endpoints in `references/apartment/measurements.md`. A file picker cannot put files in your agent's working folder.
5. [Give your assistant the scan prompt](prompts.md). Your rooms live in `references/apartment/model`, which Git ignores here.

## 3. Plan changes

- **Notes → Place a pin**. Click or tap a surface. Add a request, product URL or photos. Save. The dot marks the exact spot. Tap its numbered label to edit, or choose a list entry in Notes to center the view there. Tap a thumbnail to enlarge it. Layers can hide saved pins.
- **Measure**. Pick two surfaces. Switch between 3D and Floor plan without losing the first point. Use Cancel or Escape to stop. Near a mesh vertex the endpoint snaps. Hold Alt to bypass snapping. The distance is a straight 3D line, including any height difference. Measure at equal height for horizontal clearance. Save a label and an optional independent **On site** value in centimetres.
- Measurements record positions at capture time. Remeasure after moving furniture. Confirm dimensions and installation clearances in person before ordering, cutting or drilling.
- **Notes → Export notes & project** includes all layouts and original photos, potentially with location metadata. Transfer privately to `references/inbox/Raumwerk.json`. Use the [review prompt](prompts.md). **Project → Import project** replaces the current layouts. Export a backup first. A GLB is a visual snapshot.

## 4. Set up your private project

`pnpm workspace` creates this. It keeps files that already exist:

```text
references/
  PRIVATE.md          list of your scans, plans and photos
  scans/              GLB scans
  inbox/              exported notes and projects
  apartment/          one home
    measurements.md   spans with endpoints and sources
    model/project.ts  your rooms, shown by pnpm dev:private
    checks/           tests for pnpm test:private
```

Add photos and floor plans to the home's folder, outside `model`. Only `model` is served to the browser.

To build your room, edit `model/project.ts` or [ask your assistant](prompts.md). Start with `width`, `depth` and `height`, all in metres. Walls, doors and furniture come from the [kit](../src/components/kit.ts). [Rooms](architecture/room-interface.md) explains origins and openings. The page updates when you save. Unsure about a size? Compare it with [building standards](modeling/standards.md).

**Inspect → Model checks** lists flickering surfaces and objects that run into each other. `pnpm test:private` runs the same check from `checks/home.test.ts`. Add your own `*.test.ts` files beside it.

If something looks flat or plastic, set its [surface](modeling/materials.md). If it sits in the wrong place, compare its position with your scan before moving it.

`references` is ignored by this repository. Give it its own Git history, with a private remote if you want a backup:

```sh
git -C references init
git -C references add .
git -C references commit -m "Start my home"
```

Keep that remote private. Scans and photos show your home and photos can contain GPS positions. Updating Raumwerk with `git pull` leaves `references` alone. Run `pnpm test:private` afterwards.

For a second home run `pnpm workspace cabin`, change `storage` in its `project.ts`, then `RAUMWERK_PROJECT=cabin pnpm dev:private`. A project holds one room, or two joined by an opening.

## 5. Use a phone

Run `pnpm build --mode private`, then `pnpm preview --mode private --host <private-LAN-IP>` on a trusted network. Leave out `--mode private` for the demo. Open the printed address on your phone. Stop the server after use. Browser saves belong to one device and origin. Transfer JSON to switch devices. Never serve the repository root or publish a build with your real floor plan.

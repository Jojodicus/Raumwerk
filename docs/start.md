# Your first room

## 1. Try a layout

Follow the [quick start](../README.md). In **Plan**, drag furniture or select it to enter a position in metres. The first move creates a draft. Switch layouts at the top. Undo with Ctrl/Cmd+Z. Drag empty space to orbit, scroll or pinch to zoom. Drag empty space in Floor plan to pan. Pick a room to focus it. Explore always restores all rooms and layers.

**Explore** with WASD, click for mouse look, E to interact and Escape to release the mouse. On phones use the left pad, swipe elsewhere to look and tap an action. **Inspect** shows object details, connections and optional colliders.

## 2. Bring a scan

1. Try Scaniverse or a scanner that can export a textured **mesh**. Walk slowly around one room, overlap views and include the door frame, corners, floor and ceiling. Avoid faces, paperwork and reflections.
2. Choose mesh capture and a local **GLB** export where available. Skip public sharing. [Niantic's capture formats](https://www.nianticspatial.com/products/capture) distinguish GLB mesh exports from SPZ and PLY splats. Controls vary by version.
3. Choose **Project → Open scan**. Select a self-contained uncompressed GLB. Drag or pinch to check coverage. Bounds can include stray geometry. This preview is temporary and separate from the planner.
4. Run `pnpm workspace` in your local checkout. Put a copy in `references/scans/room.glb`. Record two independent spans, ceiling height and opening offsets with their exact endpoints in `references/apartment/measurements.md`. A file picker cannot put files in your agent's working folder.
5. [Give your assistant the scan prompt](prompts.md). A room becomes editable after reconstruction. Use a private working copy for real geometry.

## 3. Plan changes

- **Notes → Place a pin**. Click or tap a surface. Add a request, product URL or photos. Save. The dot marks the exact spot. Tap its numbered label to edit, or choose a list entry in Notes to center the view there. Tap a thumbnail to enlarge it. Layers can hide saved pins.
- **Measure**. Pick two surfaces. Switch between 3D and Floor plan without losing the first point. Use Cancel or Escape to stop. Near a mesh vertex the endpoint snaps. Hold Alt to bypass snapping. The distance is a straight 3D line, including any height difference. Measure at equal height for horizontal clearance. Save a label and an optional independent **On site** value in centimetres.
- Measurements record positions at capture time. Remeasure after moving furniture. Confirm dimensions and installation clearances in person before ordering, cutting or drilling.
- **Notes → Export notes & project** includes all layouts and original photos, potentially with location metadata. Transfer privately to `references/inbox/Raumwerk.json`. Use the [review prompt](prompts.md). **Project → Import project** replaces the current layouts. Export a backup first. A GLB is a visual snapshot.

## 4. Use a phone

Run `pnpm build`, then `pnpm preview --host <private-LAN-IP>` on a trusted network. Open the printed address on your phone. Stop the server after use. Browser saves belong to one device and origin. Transfer JSON to switch devices. Never serve the repository root or publish a build with your real floor plan.

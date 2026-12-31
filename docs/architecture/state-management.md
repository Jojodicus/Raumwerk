# State

The [version 1 schema](../../src/persistence/state.ts) stores an active layout index, names, action targets, sparse local pose and finish overrides and optional notes. Legacy projects default to empty notes. The first furniture edit in Original creates Draft. Duplicate layout copies its notes. Reset keeps evidence. JSON import replaces all layouts after validation. Undo and redo retain session snapshots only.

IndexedDB database raumwerk stores the project per browser origin and reads the old localStorage key raumwerk-v1 if no database snapshot exists. Export before clearing browser data or switching devices. JSON needs matching room definitions. It includes photos, captured world and local anchors and model and field distances in metres. Photos retain original metadata. Large attachments increase storage, undo memory and export cost. Selection, camera, scan preview and interpolation are transient. GLB captures the assembled visual model without behavior or editor history.

# Rooms

See [types](../../src/core/model.ts) and [assembly](../../src/rooms/assembly.ts). A Room factory returns metadata, measures, local items, ports, network links, references and unknowns. Each item carries layer, finish per part, collision flags and optional action, limit or light power. Instantiate lounge() or bedroom() independently for validation. UI isolation filters the assembled scene.

Port p is the bottom centre on the wall midplane, p.y equals sill. Width and height describe the structural opening before trim. align maps the second room to a first port in assembly coordinates using opposite outward normals and coincident thresholds. Only the owner provides the wall, floor infill, opening, trim and leaf. The receiver leaves that edge empty. Inspect non-owner rooms in context to see shared geometry. The demo connects one pair. Future multi-room graphs need cycle closure and explicit edge ownership checks.

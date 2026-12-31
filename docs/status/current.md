# Current state

Two synthetic rooms demonstrate furniture layouts, walk-throughs, inspection, pinned photos, measurements and private JSON handoff. [Start here](../start.md) or [choose a prompt](../prompts.md). GLB preview is local and uncalibrated. For real reconstruction start with private scale controls and the [measurement rules](../modeling/measurements.md).

Planning filters stay out of Explore. Switching camera preserves active measurements. Saved notes mark captured locations even after furniture moves. The demo has no automatic reconstruction or device sync. Keep real inventories and geometry private. `pnpm workspace` starts an ignored project for `pnpm dev:private` with separate storage. Model checks report overlaps and clashes of unrotated boxes in the closed state. See [client boundaries](../architecture/overview.md). Projects hold any number of rooms, joined by named openings and checked for closure. Walls and ceilings may slope.

Chromium review covers 1100 × 740 desktop and emulated touch at 390 × 844 and 844 × 390. Pin labels now separate from their anchors and the portrait panel shifts the view upward. Physical phone performance is unverified. The large bundle includes Rapier WASM. See [next milestones](roadmap.md).

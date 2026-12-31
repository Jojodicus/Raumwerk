# Current state

[Start here](../start.md) or see the [planner](../planner.md). Layouts and notes are shared through live.json, which `pnpm notes` reads and answers.

The two-room demo uses synthetic dimensions. Real homes start with `pnpm workspace`. Scans are previews without [scale controls](../modeling/measurements.md). `home()` in src/rooms/build.ts covers rectangular rooms. `pnpm check:home` audits any home, except sloped parts and heights.

Chromium review covers 1100 × 740 and emulated 390 × 844 and 844 × 390. Physical phones remain unverified. See [milestones](roadmap.md).

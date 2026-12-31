---
name: create-interaction
description: Wire a persistent moving or powered object
---

# Wire a persistent moving or powered object

Read [project conventions](../../../docs/systems/interactions.md).

Extend Item.action and motion in src/core/model.ts. Define target defaults and prompt in src/app/editor.ts. Feed progress to src/rendering/entities.ts and test reversal mid-motion, E, touch and JSON reload.

Avoid independent collider timers. Finish when limits and linked targets survive variant switching.

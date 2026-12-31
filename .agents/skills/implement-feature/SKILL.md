---
name: implement-feature
description: Extend the client across defined module boundaries
---

# Extend the client across defined module boundaries

Read [project conventions](../../../docs/architecture/overview.md).

Trace the workflow through src/core, adapters and src/app. Check shared assumptions. Add a failing test in tests first. Keep state JSON-safe, update schema and migration tests for durable changes. Exercise mode changes and mobile input.

Avoid storing renderer handles in variants. Finish with pnpm check and synchronized status.

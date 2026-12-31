---
name: reconcile-measurements
description: Resolve contradictory spans without altering confirmed values
---

# Resolve contradictory spans without altering confirmed values

Read [project conventions](../../../docs/modeling/measurements.md).

Group observations by matching finish faces. Record source and uncertainty separately. Build a sum constraint in src/core/model.ts format and call residual in tests/model.test.ts. Compare signed error with tolerance and list affected openings. Check finish thickness and scan drift.

Never spread errors. Finish by recording the controlling value or requesting the single missing face-to-jamb span in docs/status/open-questions.md, or under references for private rooms.

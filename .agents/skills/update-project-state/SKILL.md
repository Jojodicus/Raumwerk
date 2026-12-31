---
name: update-project-state
description: Distill verified changes into concise guidance and remove stale instructions.
---

# Maintain project memory

Review the diff, tests and docs/status/current.md. Replace obsolete claims with verified behavior, remaining limits and the next step. Keep roadmap.md for future work and open-questions.md for unresolved decisions. Update relevant room sheets privately. Record lasting tradeoffs once in docs/decisions.

When guidance causes a mistake, improve the smallest relevant instruction. Prefer a regression test for enforceable behavior. Link to the owning document and delete repeated advice. Skip edits that add no decision or action.

Run pnpm validate:agents. Review the printed word totals and trim before adding. Never raise limits just to pass. Check a fresh reader can find the next task without session history.

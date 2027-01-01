# Raumwerk

Local 3D home planning. Use English. Start with git status and [current state](docs/status/current.md). If references/inbox holds new files, offer sort-inbox. Read only relevant room sheets and .agents/skills/<task>/SKILL.md by description.

Judge work by what the user can accomplish. Anticipate ordinary mistakes and recovery paths. Propose unrequested controls and behaviour, never add them. Treat confusing controls, unintended changes and impractical layouts as defects even when tests pass. Before fixing an example, identify the failed expectation and trace its cause. Check comparable cases, including other rooms and saved layouts. Fix shared causes across affected cases while preserving deliberate exceptions. Replay the user's workflow and try to disprove the fix. Report remaining gaps. Never mark feedback addressed on implementation alone.

- Keep private originals read-only. For personal projects read references/PRIVATE.md. If absent, run pnpm workspace. Keep evidence and inventories under references. Never publish private data or serve the project root. Only src is web content. Commit or push only on request.
- Model in metres and radians, right-handed Y up, local finished floor at zero. Only src/rooms/assembly.ts places rooms. Follow [measurement priority](docs/modeling/measurements.md). Preserve confirmations and record conflicts. Demo dimensions are synthetic.
- Definitions live in src/core and src/rooms, parts in src/components, transient adapters in src/rendering and src/physics, serializable changes in src/persistence and UI in src/app. Preserve stable IDs and single shared wall ownership.
- Before any interface change read [interface rules](docs/architecture/interface.md).
- Install with pnpm install --frozen-lockfile. Start the demo with pnpm dev, the user's home with pnpm dev:private. Update tests. After every model change run pnpm check:home. Run pnpm test during development. Inspect Playwright captures for visual changes.
- Fix misleading guidance at its source. Use update-project-state for handoffs. Run pnpm validate:agents.
- Finish with pnpm format and pnpm check. Review diffs and untracked files. Report verified results and limitations.

# Raumwerk

Local 3D home planning. Use English. Start with git status and [current state](docs/status/current.md). If references/inbox holds new files, offer sort-inbox. Read only relevant room sheets and .agents/skills/<task>/SKILL.md by description. Claude uses relative symlinks.

- Keep private originals read-only. For personal projects read references/PRIVATE.md. If absent, run pnpm workspace. Keep evidence and inventories under references. Never publish private data or serve the project root. Only src is web content. Commit or push only on request.
- Model in metres and radians, right-handed Y up, local finished floor at zero. Only src/rooms/assembly.ts places rooms. Follow [measurement priority](docs/modeling/measurements.md). Preserve confirmations and record conflicts. Demo dimensions are synthetic.
- Definitions live in src/core and src/rooms, parts in src/components, transient adapters in src/rendering and src/physics, serializable changes in src/persistence and UI in src/app. Preserve stable IDs and single shared wall ownership.
- Use pnpm install --frozen-lockfile and pnpm dev. Update tests. Run pnpm test and pnpm validate:model during development. Inspect Playwright captures for visual changes.
- Fix misleading guidance at its source. Use update-project-state for handoffs. Replace stale text, remove duplication and skip session logs. Run pnpm validate:agents.
- Finish with pnpm format and pnpm check. Review diffs and untracked files. Report verified results and limitations.

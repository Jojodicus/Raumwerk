# Contributing to Raumwerk

Use Node.js 26 and pnpm 12.29.0. Install with `pnpm install --frozen-lockfile`. Run `pnpm dev` for local work and `pnpm build` then `pnpm preview` to test the static bundle. Playwright uses local Chromium on Linux when available. Run `pnpm exec playwright install chromium` otherwise.

Read the [architecture](docs/architecture/overview.md) and [current status](docs/status/current.md). Keep geometry room-local and test rotations, openings and state round-trips. Keep the demo fictional. Add a regression test, run `pnpm format` and `pnpm check`, then review the desktop and phone screenshots under test-results. Check includes types, lint, formatting, skills, model validation, Vitest and Playwright against a production build.

GitHub Actions runs checks for pull requests and pushes to main. Enable Renovate for the repository to use [weekly dependency updates](renovate.json). Review the lockfile and visual changes before merging.

## Develop alongside your own home

Your home lives in `references/<name>` with its own Git repository. See [setup](docs/start.md). The app reaches it only through `#project` in private mode. Default builds, tests and CI use the demo.

- Needed by any home? Put it in `src`, with a synthetic test. Import it from your model.
- Specific to your home? Keep it in `references`. This includes sizes, room names in tests and captures.
- Rooms live in `model/project.ts`, in metres. [build.ts](src/rooms/build.ts) makes them from a few numbers, the [kit](src/components/kit.ts) has parts for anything special. See [rooms](docs/architecture/room-interface.md), [finishes](docs/modeling/materials.md) and [standard sizes](docs/modeling/standards.md).
- Before a pull request run `pnpm check`, which ignores your home, and `pnpm check:home`, which checks types, geometry and tests in `references/<name>`. Run that after `git pull` too.
- `pnpm workspace cabin` adds a home. `RAUMWERK_PROJECT=cabin` before a command selects it.
- For a phone on a trusted network run `pnpm build --mode private`, then `pnpm preview --mode private --host <private-LAN-IP>`. Stop it afterwards. Never publish this build.
- `?dev` in the address adds collision shapes, room connections and frame statistics to the menu.
- Describe changes without your measurements or screenshots. Reproduce bugs in the demo.

## Privacy

Keep all real data in an ignored references directory or a private checkout. The client bundles source geometry into dist. Do not copy real rooms into a public branch. Check `git status --short --untracked-files=all` before staging. docs/hero.png and docs/planner.png are the only allowed PNGs by default. Recreate them only from a clean synthetic demo at 1440 × 900. Do not attach real exports, notes, photographs, addresses or logs with private paths to issues.

For a reproducible bug report include OS, browser, viewport, demo actions, expected and actual behavior. For potential vulnerabilities use a private report to the maintainer. Never include a live residence scan.

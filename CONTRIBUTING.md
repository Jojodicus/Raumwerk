# Contributing to Raumwerk

Use Node.js 26 and pnpm 12.29.0. Install with `pnpm install --frozen-lockfile`. Run `pnpm dev` for local work and `pnpm build` then `pnpm preview` to test the static bundle. Playwright uses local Chromium on Linux when available. Run `pnpm exec playwright install chromium` otherwise.

Read the [architecture](docs/architecture/overview.md) and [current status](docs/status/current.md). Keep geometry room-local and test rotations, openings and state round-trips. Keep the demo fictional. Add a regression test, run `pnpm format` and `pnpm check`, then review the desktop and phone screenshots under test-results. Check includes types, lint, formatting, skills, model validation, Vitest and Playwright against a production build.

GitHub Actions runs checks for pull requests and pushes to main. Enable Renovate for the repository to use [weekly dependency updates](renovate.json). Review the lockfile and visual changes before merging.

## Develop alongside your own home

Your home lives in `references/<name>` with its own Git repository. See [setup](docs/start.md). The app reaches it only through `#project` in private mode. Default builds, tests and CI use the demo.

- Needed by any home? Put it in `src`, with a synthetic test. Import it from your model.
- Specific to your home? Keep it in `references`. This includes sizes, room names in tests and captures.
- Before a pull request run `pnpm check`, which ignores your home, and `pnpm test:private`, which tests it.
- Describe changes without your measurements or screenshots. Reproduce bugs in the demo.

## Privacy

Keep all real data in an ignored references directory or a private checkout. The client bundles source geometry into dist. Do not copy real rooms into a public branch. Check `git status --short --untracked-files=all` before staging. The README image is the only allowed PNG by default. Recreate it only from a clean synthetic demo at 1440 × 900. Do not attach real exports, notes, photographs, addresses or logs with private paths to issues.

For a reproducible bug report include OS, browser, viewport, demo actions, expected and actual behavior. For potential vulnerabilities use a private report to the maintainer. Never include a live residence scan.

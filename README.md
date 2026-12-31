# Raumwerk

**Will that sofa fit?** Move it, measure the gap, then walk through the room.

![Raumwerk showing two furnished demo rooms in the 3D planner](docs/hero.png)

## Start

Paste this into a coding assistant such as Claude Code, Codex or Gemini CLI:

> Clone https://github.com/Jojodicus/Raumwerk and follow its AGENTS.md. Install what is missing, start the demo and give me the address.

Then tell it about [your own home](docs/start.md).

<details>
<summary>Or start it yourself</summary>

With Node.js 26 and pnpm 12:

```sh
git clone https://github.com/Jojodicus/Raumwerk.git
cd Raumwerk
pnpm install --frozen-lockfile
pnpm dev
```

</details>

The app uploads nothing. Your assistant may send files it reads to its provider.

[Developer guide](CONTRIBUTING.md) · [MIT](LICENSE) · Keep real homes and photos private.

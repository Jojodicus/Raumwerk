# Raumwerk

**Will that sofa fit?** Move it, measure the gap, then walk through the room.

![Raumwerk showing two furnished demo rooms in the 3D planner](docs/hero.png)

[Plan your own home](docs/start.md) · [Copy a prompt](docs/prompts.md) · [Developer guide](CONTRIBUTING.md)

## Try it locally

With Node.js 26 and pnpm 12 installed, run

```sh
git clone https://github.com/Jojodicus/Raumwerk.git
cd Raumwerk
pnpm install --frozen-lockfile
pnpm dev
```

Open the printed address. Drag the coffee table, try **Measure**, or choose **Explore** and press **E** to open the door.

## Plan your own home

1. Run `pnpm workspace`, then `pnpm dev:private`.
2. Drop scans, photos, links and ideas into `references/inbox`. No sorting needed.
3. Tell your coding assistant: **"Sort my inbox."**

[Next steps](docs/start.md). No account or backend. Your files stay out of this repository.

[MIT](LICENSE) · Keep real homes and photos private.

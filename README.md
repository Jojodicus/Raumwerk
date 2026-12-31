# Raumwerk

**Will that sofa fit?** Move it, measure the gap, then walk through the room.

![Raumwerk showing two furnished demo rooms in the 3D planner](docs/hero.png)

[Start with your own room](docs/start.md) · [Copy a prompt](docs/prompts.md) · [Developer guide](CONTRIBUTING.md)

## Try it locally

With Node.js 26 and pnpm 12 installed, run

```sh
git clone https://github.com/Jojodicus/Raumwerk.git
cd Raumwerk
pnpm install --frozen-lockfile
pnpm dev
```

Open the printed address. Drag the coffee table, try **Measure**, or choose **Explore** and press **E** to open the door.

The demo rooms are fictional. Bring a GLB scan for a local preview. Turn it into an editable room with measurements and a coding assistant. No account or backend required.

Run `pnpm workspace`, then `pnpm dev:private` to start [your own project](docs/start.md) in a folder Git ignores here.

[MIT](LICENSE) · Keep real homes and photos private.

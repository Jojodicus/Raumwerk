<div align="center">

<img src="src/raumwerk.svg" width="112" alt="" />

# Raumwerk

### Your home in 3D. Built by your AI assistant, arranged by you.

<a href="docs/start.md"><img src="docs/tour.avif" width="920" alt="Dragging a coffee table on the plan, recolouring a sofa, opening a door, walking into the bedroom and getting a reading corner from the assistant" /></a>

**Will that sofa fit?** Drag it in, read the distance, then walk past it.

[**Get started**](#get-started) · [Your own home](docs/start.md) · [Using the planner](docs/planner.md)

</div>

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>📐 Arrange</h3>
      Drag furniture on the plan. Distances to the walls follow, and blocked doors and collisions turn red.
    </td>
    <td width="33%" valign="top">
      <h3>🚶 Walk</h3>
      Stand in the room, open doors, switch the lights and see what is really in the way.
    </td>
    <td width="33%" valign="top">
      <h3>✨ Ask</h3>
      Pin a note: "A cosy reading corner here." The new layout appears in the open app.
    </td>
  </tr>
</table>

## Get started

You need **a computer**, **Chrome** and **a coding assistant** such as Claude Code, Codex or Gemini CLI. It installs the rest.

**1.** Paste this into your assistant:

```text
Clone https://github.com/Jojodicus/Raumwerk and follow its AGENTS.md. Install what is missing, start the demo and give me the address.
```

**2.** Describe your home. Rough is fine:

```text
Build my home: three rooms, about 60 m². Living room, bedroom and a small bathroom off a hall.
```

**3.** Walk through it, then [correct the measurements and arrange it](docs/start.md). Floor plans, photos and product links help.

<details>
<summary><b>Start the demo yourself</b></summary>
<br />

With Node.js 26 and pnpm 12:

```sh
git clone https://github.com/Jojodicus/Raumwerk.git
cd Raumwerk
pnpm install --frozen-lockfile
pnpm dev
```

</details>

> [!NOTE]
> **Your home stays on your computer.** The app uploads nothing. Your assistant may send files it reads to its provider.

<div align="center">
<sub><a href="CONTRIBUTING.md">Developer guide</a> · <a href="LICENSE">MIT</a></sub>
</div>

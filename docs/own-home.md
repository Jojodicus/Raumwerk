# Your private folder

```text
references/
  inbox/                drop anything here
  PRIVATE.md            list of what you have
  scans/                room scans
  apartment/            your home
    measurements.md     sizes and where they come from
    ideas/              sorted inspiration
    model/project.ts    your rooms
    checks/             tests for pnpm test:private
```

Only `model` reaches the browser. Keep photos and plans out of it.

## Scan a room

1. Use Scaniverse or another app that exports a textured **mesh** as **GLB**.
2. Walk slowly. Include corners, floor, ceiling and door frames. Avoid people, paperwork and mirrors.
3. Skip public sharing.
4. Drop the file into `references/inbox`.
5. Measure two walls and the ceiling height yourself. Scans can be off by a few centimetres.

Splat files (SPZ, PLY) do not work. **Project → Open scan** previews a self-contained, uncompressed GLB.

## Edit it yourself

- Rooms live in `model/project.ts`, in metres.
- Walls, doors and furniture come from the [kit](../src/components/kit.ts).
- See [rooms](architecture/room-interface.md), [finishes](modeling/materials.md) and [standard sizes](modeling/standards.md).
- Run `pnpm test:private` after changes and after `git pull`.

## Back up

```sh
git -C references init
git -C references add .
git -C references commit -m "Start my home"
```

This saves a history on this computer only. Push it to a **private** remote for a real backup. Photos can contain GPS positions.

## Add a second home

1. Run `pnpm workspace cabin`.
2. Change `storage` in `references/cabin/model/project.ts`.
3. Run `RAUMWERK_PROJECT=cabin pnpm dev:private`.

A project holds one room, or two joined by an opening.

## Use a phone

On a network you trust:

```sh
pnpm build --mode private
pnpm preview --mode private --host <private-LAN-IP>
```

Open the printed address on the phone. Stop the server afterwards. Never publish this build.

Layouts stay on each device. Move them with export and import.

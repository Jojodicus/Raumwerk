# Plan your own home

**Short version:** run two commands, drop your stuff in one folder, tell your assistant what you want.

## 1. Set up

```sh
pnpm workspace     # creates your private folder
pnpm dev:private   # opens your home
```

You see one empty room. Its sizes are placeholders.

## 2. Drop your stuff in

Put everything into **`references/inbox`**. Any name, any order:

- inspiration and screenshots
- product links in a text file
- scans, floor plans, room photos
- measurements, even handwritten

Then tell your assistant:

> Sort my inbox.

It files everything and tells you what is missing.

## 3. Build a room

Measure these, in metres:

- [ ] width and depth
- [ ] ceiling height
- [ ] doors and windows: size and distance to the nearest corner

Then say:

> Build my living room from my measurements.

The page updates by itself. Open **View → Inspect model** to check the original layout for clashes.

## 4. Try ideas

> Show me my living room with the look from my ideas folder.

Or select **Edit layout** and drag furniture. [How the planner works](planner.md).

## Good to know

- **Private:** Git ignores `references` here. Your assistant may still send files to its provider.
- **No backup yet:** [set one up](own-home.md#back-up).
- **Before you order, cut or drill:** measure again in person.

## More

| I want to                      | Go to                               |
| ------------------------------ | ----------------------------------- |
| Copy a prompt                  | [Prompts](prompts.md)               |
| Scan a room with my phone      | [Scanning](own-home.md#scan-a-room) |
| Measure, pin notes, export     | [Planner](planner.md)               |
| Open it on my phone            | [Phone](own-home.md#use-a-phone)    |
| Find a file, add a second home | [Your folder](own-home.md)          |

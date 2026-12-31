import { expect, test } from "vitest";
import { inspect } from "../src/core/plan";
import { area } from "../src/core/outline";
import { furniture, kindName, kinds } from "../src/components/catalog";
import { box, floor, item, wall } from "../src/components/kit";
import { physics } from "../src/physics/world";
import { motion, transform, type Room } from "../src/core/model";
import { home, type RoomSpec } from "../src/rooms/build";
import { apartment, assemble } from "../src/rooms/assembly";
import { project as starter } from "../templates/home/model/project";
const flat = (...rooms: RoomSpec[]) =>
  home({ title: "Flat", storage: "test", rooms });
const room = (id: string, width: number, depth: number, more = {}) => ({
  id,
  name: id,
  width,
  depth,
  ...more,
});
const problems = (...rooms: RoomSpec[]) =>
  inspect(assemble(...flat(...rooms).rooms));
// Two rooms with one of everything, fresh for every mistake.
const pair = () =>
  flat(
    room("a", 4, 3, { windows: ["top"], doors: ["b"] }),
    room("b", 3, 3, { rightOf: "a", doors: ["bottom"] }),
  ).rooms;
const find = (r: Room, id: string) => r.items.find((i) => i.id === id)!;
test("the demo, the starter and awkward plans are sound", () => {
  expect(inspect(apartment)).toEqual([]);
  expect(inspect(assemble(...starter.rooms))).toEqual([]);
  // Different sizes and heights, a ring, a shift past a corner and a passage
  // as wide as the room.
  expect(
    problems(
      room("a", 4, 3, { height: 2.7 }),
      room("b", 3, 4, { rightOf: "a", shift: -1, doors: ["a", "top"] }),
      room("c", 2, 2, { below: "a", shift: 2, doors: ["a"] }),
      room("d", 3, 2, {
        below: "b",
        doors: [{ to: "c", at: 0.2 }, "b"],
        windows: ["right"],
      }),
      room("e", 1.8, 2, {
        leftOf: "c",
        doors: [{ to: "c", open: true, width: 2, height: 2.5 }],
        height: 2.5,
      }),
      room("f", 1, 1.5, { above: "a", doors: ["a"], windows: [] }),
    ),
  ).toEqual([]);
});
test("a room keeps its clear sizes and corrections move the neighbours", () => {
  for (const width of [4, 4.35]) {
    const [, b] = assemble(
      ...flat(
        room("a", width, 3),
        room("b", 3, 3, { rightOf: "a", doors: ["a"] }),
      ).rooms,
    );
    expect(b.pose.p[0]).toBeCloseTo(width + 0.12);
    expect(b.room.measures[0].value).toBe(3);
  }
});
test("a shared wall has one owner and IDs name the neighbour", () => {
  const [a, b] = pair();
  const ids = (r: Room) => r.items.map((i) => i.id);
  expect(ids(a)).toEqual(
    expect.arrayContaining(["wall-b", "door-b", "threshold-b", "window-top"]),
  );
  expect(ids(b).filter((id) => /-a$/.test(id))).toEqual([]);
  expect([a, b].map((r) => find(r, "switch").layer)).toEqual([
    "Electrical",
    "Electrical",
  ]);
});
test("doors open into the room that lists them", () => {
  for (const hinge of ["start", "end"] as const)
    for (const side of ["rightOf", "leftOf", "above", "below"] as const)
      for (const lists of ["a", "b"]) {
        const door = { to: lists === "a" ? "b" : "a", hinge };
        const { rooms } = flat(
          room("a", 3, 3, lists === "a" ? { doors: [door] } : {}),
          room("b", 3, 3, {
            [side]: "a",
            ...(lists === "b" && { doors: [door] }),
          }),
        );
        const [a, b] = assemble(...rooms);
        const leaf = find(a.room, "door-b"),
          [x, , z] = transform(motion(leaf, 1), leaf.parts[0].offset);
        const inB = transform({ p: [0, 0, 0], yaw: 0 }, [
          x - b.pose.p[0],
          0,
          z - b.pose.p[2],
        ]);
        const inside = (u: number, v: number) =>
          u > 0 && u < 3 && v > 0 && v < 3;
        expect(inside(x, z), `${side} ${hinge} a`).toBe(lists === "a");
        expect(inside(inB[0], inB[2]), `${side} ${hinge} b`).toBe(
          lists === "b",
        );
      }
});
test("furniture stands with its back to the wall it names", () => {
  for (const kind of kinds)
    expect(
      problems(
        room("a", 7, 7, {
          furniture: (["top", "right", "bottom", "left"] as const).map(
            (wall) => ({ kind, wall }),
          ),
        }),
      ),
      kind,
    ).toEqual([]);
  expect(kinds.every((kind) => kindName(kind))).toBe(true);
  expect(furniture("bed", "bed", [1, 0, 1]).name).toBe("Double bed");
});
test("a hand-made room joins an outer door", () => {
  const { rooms } = flat(room("a", 4, 3, { doors: ["right"] }));
  const [door] = rooms[0].ports;
  const w = 3,
    d = 3,
    t = 0.3;
  const attic: Room = {
    ...rooms[0],
    id: "attic",
    name: "Attic",
    ports: [
      {
        ...door,
        id: "a",
        owner: false,
        to: "a/to-right",
        p: [-t / 2, 0, 1.5],
        yaw: -Math.PI / 2,
      },
    ],
    links: [],
    items: [
      floor(w, d),
      wall("rear", [w / 2, 0, -t / 2], 0, [0, 0, -1], w + 2 * t, 2.5, t),
      wall("front", [w / 2, 0, d + t / 2], 0, [0, 0, 1], w + 2 * t, 2.5, t),
      wall("right", [w + t / 2, 0, d / 2], Math.PI / 2, [1, 0, 0], d, 2.5, t),
    ],
  };
  expect(inspect(assemble(rooms[0], attic))).toEqual([]);
});
test("mistakes in the numbers say what to change", () => {
  const a = room("a", 4, 3);
  for (const [rooms, text] of [
    [[a, room("b", 3, 3, { rightOf: "x" })], 'no room "x"'],
    [[a, room("a", 3, 3, { rightOf: "a" })], 'Two rooms are called "a"'],
    [[a, room("b", 3, 3)], "name one earlier room"],
    [[a, room("b", 0, 3, { rightOf: "a" })], "width 0"],
    [
      [
        a,
        room("b", 3, 3, { below: "a" }),
        room("c", 3, 3, { rightOf: "a", shift: 2 }),
        room("d", 3, 3, { rightOf: "b" }),
      ],
      "d and c overlap by",
    ],
    [[a, room("b", 3, 3, { rightOf: "a", doors: ["c"] })], "no such room"],
    [[{ ...a, doors: [{ to: "top", at: 3.5 }] }], "does not fit"],
    [[{ ...a, windows: [{ wall: "top", sill: 1.5 }] }], "high"],
    [[{ ...a, windows: ["top", "top"] }], "covers another"],
    [
      [{ ...a, windows: ["right"] }, room("b", 3, 3, { rightOf: "a" })],
      "room behind it",
    ],
  ] as [RoomSpec[], string][])
    expect(() => flat(...rooms), text).toThrow(text);
});
test("the check names each mistake in a model", () => {
  const cases: [string, (a: Room, b: Room) => void][] = [
    [
      "Wall outside the home: Wall a/wall-top",
      (a) => {
        find(a, "wall-top").p[0] -= 3;
      },
    ],
    [
      "Missing wall: b (b)",
      (_, b) => {
        find(b, "wall-right").p[0] += 0.5;
      },
    ],
    [
      "Door without a wall: opening a/to-b",
      (a) => {
        find(a, "wall-b").p[2] += 4;
      },
    ],
    [
      "Closed opening: opening a/to-b",
      (a) => {
        find(a, "wall-b").parts = [
          box([3, 2.5, 0.12], "#ffffff", [1.5, 1.25, 0]),
        ];
      },
    ],
    [
      "Gap in the floor",
      (a) => {
        a.items = a.items.filter((i) => i.id !== "threshold-b");
      },
    ],
    [
      "Gap at a wall corner: a (a) at x 0.01, z 0.01",
      (a) => {
        const top = find(a, "wall-top");
        top.parts = top.parts.filter((p) => p.offset[0] - p.size[0] / 2 > 0.01);
        top.parts.push(box([1.2, 2.5, 0.3], "#ffffff", [0.9, 1.25, 0]));
      },
    ],
    [
      "Rooms overlap: a and b",
      (a) => {
        find(a, "floor").parts[0].size[0] += 1;
      },
    ],
    [
      "Wall in another room: Wall a/divider crosses b (b)",
      (a) => {
        a.items.push(wall("divider", [5.5, 0, 1.5], 0, [0, 0, 1], 2, 2.5, 0.1));
      },
    ],
    [
      "Blocked door: Sofa b/sofa",
      (_, b) => {
        b.items.push(furniture("sofa", "sofa", [0.5, 0, 1.5]));
      },
    ],
    [
      "Furniture in a wall or outside: Sofa a/sofa",
      (a) => {
        a.items.push(furniture("sofa", "sofa", [0.5, 0, 2]));
      },
    ],
  ];
  for (const [text, spoil] of cases) {
    const [a, b] = pair() as [Room, Room];
    spoil(a, b);
    expect(inspect(assemble(a, b)).join("\n"), text).toContain(text);
  }
  const [a, b] = pair();
  a.items.push(item("wall-b", "Copy", [1, 0, 1], []));
  expect(() => assemble(a, b!)).toThrow("Duplicate ID in a: wall-b");
});
test("areas are exact, also where outlines overlap", () => {
  const rect = (x: number, z: number, w: number, d: number) => [
    [x, z],
    [x + w, z],
    [x + w, z + d],
    [x, z + d],
  ];
  expect(area([rect(0, 0, 1.5, 4)])).toBeCloseTo(6, 9);
  expect(area([rect(0, 0, 2, 2), rect(1, 1, 2, 2)])).toBeCloseTo(7, 9);
  const diamond = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  expect(area([diamond])).toBeCloseTo(2, 9);
  // Crossing slanted edges.
  expect(area([diamond, rect(0, -1, 1, 2)])).toBeCloseTo(3, 9);
  expect(area([diamond, rect(-0.5, -0.5, 1, 1), rect(3, 3, 1, 1)])).toBeCloseTo(
    3,
    9,
  );
});
test("a closed door stops the walker, an open one lets them through", async () => {
  const placed = assemble(...pair());
  for (const open of [0, 1]) {
    const sim = await physics({ x: 2, z: 1.5 });
    for (const { room, pose } of placed)
      for (const i of room.items)
        for (const b of i.parts.filter((b) => b.solid)) {
          const at = motion(i, open);
          sim.add(b)(
            { p: transform(pose, at.p), yaw: pose.yaw + at.yaw },
            true,
          );
        }
    sim.world.step();
    for (let n = 0; n < 200; n++) sim.move(2, 0);
    if (open) expect(sim.position().x).toBeGreaterThan(5);
    else expect(sim.position().x).toBeLessThan(4);
    sim.world.free();
  }
});
test("measured spans are compared, wet rooms are tiled, balcony doors glazed", () => {
  const rooms: Parameters<typeof home>[0]["rooms"] = [
    { id: "kitchen", name: "Kitchen", width: 3.45, depth: 3 },
    {
      id: "bath",
      name: "Bath",
      width: 2.05,
      depth: 3,
      rightOf: "kitchen",
      doors: ["kitchen", { to: "right", glass: true }],
      furniture: [{ kind: "toilet", wall: "top" }],
    },
  ];
  const make = (width: number) =>
    home({
      title: "t",
      storage: "t",
      rooms,
      spans: [{ rooms: ["kitchen", "bath"], width }],
    });
  expect(() => make(5.55)).toThrow(/together are 5.62 m wide, but 5.55 m/);
  const bath = make(5.62)
    .rooms.flat()
    .find((r) => r.id === "bath")!;
  const floor = bath.items.find((i) => i.id === "floor")!;
  expect(floor.parts[1].surface).toBe("stone");
  expect(
    bath.items.some(
      (i) => i.action === "door" && i.parts[0].surface === "glass",
    ),
  ).toBe(true);
});

import { costs, euros, sold, type Line } from "../core/costs";
import type { Entity } from "../rendering/entities";
import { apartment } from "../rooms/assembly";
import type { Layouts } from "./layouts";
import { roomOf } from "./rooms";
import { el, make, productName } from "./ui";
const day = (seen: string) =>
  new Date(seen).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
// What the shown layout costs, room by room, with the way to every shop.
export function shopping(plan: Layouts, list: Entity[]) {
  const menu = el<HTMLElement>("costs");
  function row({ name, count, product: { url, price } }: Line) {
    const each = count + " ×" + (price === undefined ? "" : " " + euros(price));
    return make(
      "li",
      {},
      make(
        "span",
        {},
        productName(name, url),
        ...(count > 1 ? [make("small", { textContent: each })] : []),
      ),
      make("em", {
        textContent: price === undefined ? "No price" : euros(price * count),
      }),
    );
  }
  function fill() {
    const removed = new Set(plan.variant.removed),
      there = list.filter(
        (e) => !removed.has(e.id) && !(e.owner && removed.has(e.owner)),
      );
    const rooms = costs(
      there.map((e) => ({ id: e.id, room: roomOf(e, list), item: e.item })),
    );
    const shown = apartment.flatMap(({ room }) => {
      const sum = rooms.get(room.id);
      return sum?.lines.length ? [{ room, ...sum }] : [];
    });
    el("costRooms").replaceChildren(
      ...shown.map(({ room, lines, total, unpriced }) =>
        make(
          "section",
          {},
          make(
            "h2",
            {},
            make("span", { textContent: room.name }),
            make("em", { textContent: euros(total) }),
          ),
          make("ul", {}, ...lines.map(row)),
          // A sum that leaves something out says so.
          ...(unpriced
            ? [
                make("p", {
                  textContent: `${unpriced} ${unpriced === 1 ? "piece has" : "pieces have"} no price`,
                }),
              ]
            : []),
        ),
      ),
    );
    const total = shown.reduce((s, r) => s + r.total, 0);
    el("costTotal").hidden = shown.length < 2;
    el("costTotal").replaceChildren(
      make("span", { textContent: "All rooms" }),
      make("em", { textContent: euros(total) }),
    );
    const seen = shown
      .flatMap((r) => r.lines.flatMap((l) => l.product.seen ?? []))
      .sort()[0];
    el("costNote").hidden = !!shown.length && !seen;
    el("costNote").textContent = !shown.length
      ? "No products in this layout"
      : seen
        ? "Prices from " + day(seen)
        : "";
  }
  // Homes without products need no list.
  el("costsButton").hidden = !apartment.some(({ room }) =>
    room.items.some((i) => sold(i).length),
  );
  menu.addEventListener("beforetoggle", (ev) => {
    if ((ev as ToggleEvent).newState === "open") fill();
  });
  // Undo and other devices change the layout while the list is open. Pieces
  // reach their new room with the next picture.
  plan.listen(() => {
    if (menu.matches(":popover-open")) setTimeout(fill, 60);
  });
}

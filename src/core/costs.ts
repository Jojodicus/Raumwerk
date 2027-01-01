import type { Item, Product } from "./model.ts";
export type Piece = { id: string; room: string; item: Item };
export type Line = {
  name: string;
  product: Product;
  // The pieces of this product. A copy can hold several.
  ids: string[];
  count: number;
};
export type Costs = { lines: Line[]; total: number; unpriced: number };
const furnishings = ["Furniture", "Decoration", "Lighting"];
export const euros = (n: number) =>
  n.toLocaleString("en-GB", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
  });
// What a copied piece brings along counts, too.
export const sold = ({ name, product, included = [] }: Item) => [
  ...(product ? [{ name, product }] : []),
  ...included,
];
// The products of every room. Guest seats are the spare chairs in another
// place, and parts belong to their piece.
export function costs(pieces: Piece[]) {
  const rooms = new Map<string, Costs>();
  for (const { id, room, item } of pieces) {
    const list = sold(item),
      part = item.parent || (item.extension && item.action);
    if (item.extension?.guest) continue;
    if (!list.length && (part || !furnishings.includes(item.layer))) continue;
    const sum = rooms.get(room) ?? { lines: [], total: 0, unpriced: 0 };
    rooms.set(room, sum);
    if (!item.product && !part && furnishings.includes(item.layer))
      sum.unpriced++;
    for (const { name: piece, product } of list) {
      const name = product.name ?? piece,
        key = JSON.stringify([name, product.url, product.price]);
      let line = sum.lines.find(
        (l) => JSON.stringify([l.name, l.product.url, l.product.price]) === key,
      );
      if (!line) sum.lines.push((line = { name, product, ids: [], count: 0 }));
      line.count++;
      if (!line.ids.includes(id)) line.ids.push(id);
      if (product.price === undefined) sum.unpriced++;
      // Whole cents, so that sums stay exact.
      else sum.total = Math.round((sum.total + product.price) * 100) / 100;
    }
  }
  return rooms;
}

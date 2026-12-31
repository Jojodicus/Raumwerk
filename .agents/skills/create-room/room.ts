import type { Room, Measure, Port } from "../../../src/core/model.ts";
import { floor, ceiling } from "../../../src/components/kit.ts";
export function measuredShell(
  id: string,
  name: string,
  origin: string,
  measures: Measure[],
  ports: Port[],
  references: string[],
): Room {
  const get = (key: string) => measures.find((m) => m.id === key)!.value;
  const w = get("width"),
    d = get("depth");
  return {
    id,
    name,
    origin,
    measures,
    ports,
    references,
    items: [floor(w, d), ceiling(w, d, get("height"))],
    links: [],
    unknowns: ["Walls and openings pending"],
  };
}

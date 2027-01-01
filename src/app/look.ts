import type { View } from "./camera";
import { parse } from "../persistence/state";
import type { Layouts } from "./layouts";
// The assistant asks for a picture through the address. Such a page belongs to
// nobody: it shows what is asked, has no controls and saves nothing.
export type Look = {
  view: "plan" | "3d" | "walk";
  room?: string;
  piece?: string;
  // Its ID.
  layout: string;
};
const asked = import.meta.env.DEV
  ? new URLSearchParams(location.search).get("look")
  : null;
export const look = asked ? (JSON.parse(asked) as Look) : undefined;
const frames = async (n: number) => {
  while (n--) await new Promise(requestAnimationFrame);
};
export async function present(
  { view, room, piece, layout }: Look,
  plan: Layouts,
  // Shows it and names what does not exist.
  show: (view: View, room?: string, piece?: string) => string | undefined,
  // Light and shadows are complete.
  still: () => boolean,
) {
  document.body.classList.add("looking");
  let problem: string | undefined;
  try {
    const got = await fetch("./live", {
      headers: { Accept: "application/json" },
    });
    const { state } = (await got.json()) as { state?: unknown };
    if (state) {
      const s = parse(JSON.stringify(state)),
        active = s.variants.findIndex((v) => v.id === layout);
      plan.rebase(() => ({ ...s, active: Math.max(0, active) }));
    }
    // Pieces and their collision shapes move first.
    await frames(3);
    problem = show(
      view === "plan" ? "top" : view === "3d" ? "orbit" : "walk",
      room,
      piece,
    );
    const end = performance.now() + 8000;
    do await frames(5);
    while (!still() && performance.now() < end);
    await frames(3);
  } catch (error) {
    problem = String(error);
  }
  if (problem) document.body.dataset.problem = problem;
  document.body.dataset.looked = "true";
}

// Movement of the interface. Entrances and exits are transitions in style.css.
// Here is what CSS cannot see: contents that change in place.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const out = "cubic-bezier(0.2, 0.8, 0.3, 1)",
  spring =
    "linear(0, 0.32 11%, 0.77 24%, 1.03 37%, 1.07 46%, 1.03 60%, 0.995 78%, 1)";
export function play(
  node: Element,
  frames: PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions = {},
) {
  if (calm.matches) return;
  return node.animate(frames, { duration: 180, easing: out, ...options });
}
// Blends two pictures of the page. The change draws the new one itself.
export function crossfade(change: () => void, on = true) {
  if (!on || calm.matches || !("startViewTransition" in document))
    return change();
  const fading = document.startViewTransition(change);
  // A newer change replaces a running one.
  for (const p of [fading.ready, fading.finished]) p.catch(() => undefined);
}
// Refuses a value where it was entered.
export const shake = (node: Element) =>
  play(
    node,
    { translate: ["0", "-5px", "5px", "-3px", "0"], color: ["#b03a22", ""] },
    { duration: 300 },
  );
// New words in the same place.
export function swap(node: HTMLElement, text: string) {
  const before = node.textContent;
  if (before === text) return;
  node.textContent = text;
  if (before)
    play(node, {
      opacity: [0, 1],
      filter: ["blur(3px)", "blur(0)"],
      translate: ["0 4px", "0"],
    });
}
// A count rolls up or down. Its first value pops in.
export function roll(node: HTMLElement, value: number) {
  const before = Number(node.dataset.value ?? 0);
  if (before === value) return;
  node.dataset.value = String(value);
  node.textContent = value ? String(value) : "";
  if (!value) return;
  if (!before)
    return void play(
      node,
      { scale: [0.6, 1], opacity: [0, 1] },
      { duration: 320, easing: spring },
    );
  const way = value > before ? 1 : -1;
  play(node, {
    scale: [1.18, 1],
    translate: [`0 ${way * 5}px`, "0"],
  });
}
// The mark of the chosen button slides from the last one.
export function glide(group: HTMLElement) {
  const chosen = () =>
    group.querySelector<HTMLElement>(':scope > [aria-pressed="true"]');
  let last = chosen();
  group.classList.add("glide");
  new MutationObserver(() => {
    const next = chosen(),
      from = last;
    if (next === from) return;
    last = next;
    if (!next || !from?.offsetWidth || !next.offsetWidth) return;
    const x = from.offsetLeft - next.offsetLeft,
      y = from.offsetTop - next.offsetTop;
    play(
      next,
      {
        transform: [
          `translate(${x}px, ${y}px) scaleX(${from.offsetWidth / next.offsetWidth})`,
          "none",
        ],
      },
      { duration: 240, pseudoElement: "::before" },
    );
  }).observe(group, {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-pressed"],
  });
}
// Rows that stay move to their new place, new ones fade in. Rows carry an ID.
export function flow(root: HTMLElement, change: () => void) {
  const rows = () =>
    root.getClientRects().length && !calm.matches
      ? [...root.querySelectorAll<HTMLElement>("li[data-id]")].filter(
          (row) => row.getClientRects().length,
        )
      : [];
  const before = new Map(
    rows().map((row) => [row.dataset.id, row.getBoundingClientRect().top]),
  );
  change();
  if (!before.size) return;
  for (const row of rows()) {
    const top = before.get(row.dataset.id),
      by = top === undefined ? 0 : top - row.getBoundingClientRect().top;
    if (top === undefined) play(row, { opacity: [0, 1], scale: [0.96, 1] });
    else if (Math.abs(by) > 1)
      play(row, { translate: [`0 ${by}px`, "0"] }, { duration: 240 });
  }
}
// Something new lands on its spot.
export const land = (node: Element) =>
  play(
    node,
    { translate: ["0 -18px", "0"], scale: [1.25, 1], opacity: [0, 1] },
    { duration: 380, easing: spring },
  );

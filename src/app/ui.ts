import {
  createIcons,
  createElement,
  Box,
  Camera,
  Check,
  ChevronDown,
  Copy,
  Cuboid,
  Download,
  Eye,
  House,
  Keyboard,
  Layers,
  Lock,
  TriangleAlert,
  MapPin,
  MapPinPlus,
  Maximize,
  Minus,
  PersonStanding,
  Plus,
  Redo2,
  RotateCw,
  RotateCwSquare,
  Ruler,
  RulerDimensionLine,
  Send,
  SquareDashed,
  Sofa,
  Trash2,
  Undo2,
  Upload,
  PanelsTopLeft,
  Plug,
  X,
  type IconNode,
} from "lucide";
createIcons({
  icons: {
    Box,
    Camera,
    Check,
    ChevronDown,
    Copy,
    Cuboid,
    Download,
    Eye,
    House,
    Keyboard,
    Layers,
    Lock,
    TriangleAlert,
    MapPin,
    MapPinPlus,
    Maximize,
    Minus,
    PersonStanding,
    Plus,
    Redo2,
    RotateCw,
    RotateCwSquare,
    Ruler,
    RulerDimensionLine,
    Send,
    SquareDashed,
    Sofa,
    Trash2,
    Undo2,
    Upload,
    PanelsTopLeft,
    Plug,
    X,
  },
});
export const el = <E extends HTMLElement = HTMLButtonElement>(id: string) =>
  document.getElementById(id) as unknown as E;
export const field = (id: string) => el<HTMLInputElement>(id);
// Builds an element from properties and children.
export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { [P in keyof HTMLElementTagNameMap[K]]?: unknown } = {},
  ...children: (Node | string)[]
) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
export function iconButton(icon: IconNode, title: string, act: () => void) {
  const button = make(
    "button",
    { type: "button", title, className: "icon", onclick: act },
    createElement(icon),
  );
  button.setAttribute("aria-label", title);
  return button;
}
for (const button of document.querySelectorAll<HTMLElement>("button[title]"))
  button.setAttribute(
    "aria-label",
    button.title.replace(/ \((?:.|Del|Ctrl\+.)\)$/, ""),
  );
// The scene is redrawn only while something changes. See main.ts.
let until = 0;
export const wake = (ms = 100) => {
  until = Math.max(until, performance.now() + ms);
};
export const awake = (now: number) => now <= until;
// Spoken by screen readers. Sighted users see it happen.
export const say = (text: string) => (el("say").textContent = text);
let timer = 0;
export const hush = () => (el("toast").hidden = true);
// Stays until saving works again.
export function warn(text?: string, act?: [string, () => void]) {
  el("warning").hidden = !text;
  if (!text || !act) return;
  el("warningText").textContent = text;
  el("warningAction").textContent = act[0];
  el("warningAction").onclick = act[1];
}
// One short message, optionally with a way back.
export function toast(text: string, action?: [string, () => void]) {
  const box = el("toast"),
    button = el("toastAction");
  el("toastText").textContent = text;
  button.hidden = !action;
  if (action) {
    button.textContent = action[0];
    button.onclick = () => {
      box.hidden = true;
      action[1]();
      wake();
    };
  }
  box.hidden = false;
  clearTimeout(timer);
  const close = () => (box.hidden = true);
  timer = window.setTimeout(close, 7000);
  box.onpointerenter = () => clearTimeout(timer);
  box.onpointerleave = () => (timer = window.setTimeout(close, 2500));
}
export const typing = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement &&
    !["checkbox", "radio", "range", "color"].includes(target.type));
// Remembered in this browser. Never part of a layout.
export function preference<T>(key: string, fallback: T): { value: T } {
  const name = "raumwerk-" + key;
  let value = fallback;
  try {
    value = (JSON.parse(localStorage.getItem(name) ?? "null") as T) ?? fallback;
  } catch {
    // Unreadable values fall back.
  }
  return {
    get value() {
      return value;
    },
    set value(next: T) {
      value = next;
      try {
        localStorage.setItem(name, JSON.stringify(next));
      } catch {
        // Private windows can refuse storage.
      }
    },
  };
}
// Blends two pictures of the page. The change draws the new one itself.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
export function crossfade(change: () => void, on = true) {
  if (!on || calm.matches || !("startViewTransition" in document))
    return change();
  const fading = document.startViewTransition(change);
  // A newer change replaces a running one.
  for (const p of [fading.ready, fading.finished]) p.catch(() => undefined);
}
// Clipboards need a secure page. Phones on the home network have none.
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = make("textarea", { value: text });
    document.body.append(area);
    area.select();
    const done = document.execCommand("copy");
    area.remove();
    return done;
  }
}
// Refuses a value where it was entered.
export const shake = (node: HTMLElement) =>
  node.animate(
    { translate: ["0", "-5px", "5px", "-3px", "0"], color: ["#b03a22", ""] },
    300,
  );

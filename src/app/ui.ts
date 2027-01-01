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
  Mouse,
  PersonStanding,
  Plus,
  Redo2,
  RotateCw,
  RotateCwSquare,
  Ruler,
  RulerDimensionLine,
  Send,
  ShoppingCart,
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
import { swap } from "./motion";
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
    Mouse,
    PersonStanding,
    Plus,
    Redo2,
    RotateCw,
    RotateCwSquare,
    Ruler,
    RulerDimensionLine,
    Send,
    ShoppingCart,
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
  if (box.hidden) el("toastText").textContent = text;
  else swap(el("toastText"), text);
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
  // Above an open menu, which lies in the top layer.
  if (box.matches(":popover-open")) box.hidePopover();
  box.showPopover();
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
// The name of a product opens its shop. Without a link it copies itself.
export function productName(name: string, url?: string) {
  if (url)
    return make("a", {
      textContent: name,
      href: url,
      target: "_blank",
      rel: "noopener noreferrer",
      title: "Open " + new URL(url).hostname,
    });
  const button = make("button", {
    type: "button",
    textContent: name,
    title: "Copy the name",
    className: "copy",
    onclick: async () => {
      toast(
        (await copyText(name))
          ? name + " copied"
          : "Copying is not allowed here",
      );
    },
  });
  return button;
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

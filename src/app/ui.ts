import {
  createIcons,
  Box,
  Footprints,
  DraftingCompass,
  Scan,
  Layers,
  FolderOpen,
  X,
  Copy,
  RotateCcw,
  MapPin,
  PanelsTopLeft,
  Focus,
  Ruler,
  Undo2,
  Redo2,
  Activity,
} from "lucide";
import { layers, type Layer } from "../core/model.ts";
createIcons({
  icons: {
    Box,
    Footprints,
    DraftingCompass,
    Scan,
    Layers,
    FolderOpen,
    X,
    Copy,
    RotateCcw,
    MapPin,
    PanelsTopLeft,
    Focus,
    Ruler,
    Undo2,
    Redo2,
    Activity,
  },
});
export const el = (id: string) =>
  document.getElementById(id) as HTMLInputElement;
export const hidden = new Set<Layer>();
for (const layer of layers) {
  const label = document.createElement("label"),
    input = document.createElement("input");
  input.type = "checkbox";
  input.checked = true;
  input.onchange = () => {
    if (input.checked) hidden.delete(layer);
    else hidden.add(layer);
  };
  label.append(layer, input);
  el("visibility").append(label);
}
export function panel(id: string, title: string) {
  if (el("panel").hidden || el(id).hidden) el("panel").scrollTop = 0;
  el("panel").classList.remove("left");
  el("panel").hidden = false;
  el("heading").textContent = title;
  for (const key of [
    "journal",
    "annotation",
    "visibility",
    "project",
    "object",
    "diagnostics",
  ])
    el(key).hidden = key !== id;
}
el("layers").onclick = () => panel("visibility", "Layers");
el("files").onclick = () => panel("project", "Project");
el("info").onclick = () => panel("diagnostics", "Model checks");
export const output = document.querySelector("output")!;

for (const button of document.querySelectorAll("button[title]"))
  button.setAttribute("aria-label", button.getAttribute("title")!);
el("variant").onclick = () => {
  if (document.body.dataset.mode !== "walk") el("files").click();
};

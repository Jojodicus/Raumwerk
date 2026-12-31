import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import type { Group } from "three";
export function save(data: BlobPart, ext: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = "Raumwerk." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function glb(model: Group) {
  const data = await new GLTFExporter().parseAsync(model, {
    binary: true,
    onlyVisible: false,
  });
  save(data as ArrayBuffer, "glb");
}

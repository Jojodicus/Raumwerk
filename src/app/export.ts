import type { Group, Object3D } from "three";
export function save(data: BlobPart, ext: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = "Raumwerk." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export async function glb(model: Group) {
  const { GLTFExporter } =
    await import("three/addons/exporters/GLTFExporter.js");
  // Live reflections have no GLB material. The mirror below them exports.
  const copy = model.clone();
  const transient: Object3D[] = [];
  copy.traverse((o) => {
    if (o.userData.transient) transient.push(o);
  });
  for (const o of transient) o.removeFromParent();
  const data = await new GLTFExporter().parseAsync(copy, {
    binary: true,
    onlyVisible: false,
  });
  save(data as ArrayBuffer, "glb");
}

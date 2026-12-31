import { openSync, readSync, closeSync } from "node:fs";
const f = openSync(process.argv[2], "r");
function read(n) {
  const data = Buffer.alloc(n);
  if (readSync(f, data) !== n) throw Error("Truncated GLB");
  return data;
}
const h = read(20);
if (
  h.toString("ascii", 0, 4) !== "glTF" ||
  h.readUInt32LE(4) !== 2 ||
  h.readUInt32LE(12) > 64000000
)
  throw Error("Expected GLB 2 with JSON under 64 MB");
const j = JSON.parse(read(h.readUInt32LE(12)).toString());
closeSync(f);
console.log(j.nodes.length, "nodes", j.materials?.length, "materials");
for (const mesh of j.meshes)
  for (const p of mesh.primitives) {
    const a = j.accessors[p.attributes.POSITION];
    console.log(mesh.name, a.count, "vertices, local bounds", a.min, a.max);
  }

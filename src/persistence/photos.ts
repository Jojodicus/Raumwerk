import type { State } from "./state.ts";
// Layouts name their photos by content. The pictures themselves are kept once
// and travel once.
export function label(data: string) {
  const hash = [0xdeadbeef, 0x41c6ce57, 0x9e3779b9, 0x7f4a7c15],
    prime = [2654435761, 1597334677, 3266489909, 668265263];
  for (let i = 0; i < data.length; i++) {
    const code = data.charCodeAt(i);
    for (let k = 0; k < 4; k++) hash[k] = Math.imul(hash[k] ^ code, prime[k]);
  }
  for (let k = 0; k < 4; k++) {
    hash[k] = Math.imul(hash[k] ^ (hash[k] >>> 16), 2246822507);
    hash[k] ^= hash[(k + 1) % 4] >>> 13;
  }
  return (
    hash.map((n) => (n >>> 0).toString(16).padStart(8, "0")).join("") +
    "." +
    data.slice(11, data.indexOf(";"))
  );
}
const inline = (photo: string) => photo.startsWith("data:");
// Hands over pictures that older files and backups carry inside.
export function unpack(s: State, keep: (name: string, data: string) => void) {
  if (!s.notes.some((n) => n.photos.some(inline))) return s;
  const notes = s.notes.map((n) => ({
    ...n,
    photos: n.photos.map((p) => {
      if (!inline(p)) return p;
      const name = label(p);
      keep(name, p);
      return name;
    }),
  }));
  return { ...s, notes };
}
// A backup stands on its own.
export async function pack(
  s: State,
  find: (name: string) => Promise<string | undefined>,
): Promise<State> {
  const notes = await Promise.all(
    s.notes.map(async (n) => ({
      ...n,
      photos: await Promise.all(
        n.photos.map(async (p) => (await find(p)) ?? p),
      ),
    })),
  );
  return { ...s, notes };
}
export const named = (s: State) => [
  ...new Set(s.notes.flatMap((n) => n.photos)),
];

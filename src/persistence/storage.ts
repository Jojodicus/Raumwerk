import { parse, initial, type State } from "./state";
const key = "raumwerk-v1";
export async function storage() {
  let db: IDBDatabase | undefined;
  let state = initial();
  try {
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("raumwerk", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("projects");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const read = db.transaction("projects").objectStore("projects").get(key);
    const stored = await new Promise<string | undefined>((resolve, reject) => {
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
    const data = stored ?? localStorage.getItem(key);
    if (data) state = parse(data);
  } catch {
    db = undefined;
    alert("Unable to read local data. Export changes as JSON.");
  }
  return {
    state,
    write(s: State) {
      if (!db) return;
      const tx = db.transaction("projects", "readwrite");
      tx.onabort = () => alert("Save failed. Export your project as JSON.");
      tx.objectStore("projects").put(JSON.stringify(s), key);
    },
  };
}

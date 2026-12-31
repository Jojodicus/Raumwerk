import { parse, initial, type State } from "./state";
export async function storage(key: string) {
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
      // Without this, closing the page right after saving loses the change.
      tx.commit();
    },
  };
}

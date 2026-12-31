import { initial, outdated, parse, type State } from "./state";
export async function storage(
  key: string,
  // Reports a problem, or that saving works. Earlier data that cannot be read
  // is handed over.
  report: (problem?: string, unreadable?: string) => void,
  // Another tab saved something.
  heard: (s: State) => void,
) {
  let db: IDBDatabase | undefined;
  let state = initial(),
    whole = false,
    base: State | undefined,
    lost: string | undefined;
  const shelf = (mode?: IDBTransactionMode) =>
    db!.transaction("projects", mode).objectStore("projects");
  const read = (key: string) =>
    new Promise<string | undefined>((resolve, reject) => {
      const got = shelf().get(key);
      got.onsuccess = () => resolve(got.result);
      got.onerror = () => reject(got.error);
    });
  const settled = () =>
    lost ? report("Earlier layouts cannot be read", lost) : report();
  const failed = () => report("Changes are not saved");
  try {
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("raumwerk", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("projects");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    lost = await read(key + " unreadable");
    const data = (await read(key)) ?? localStorage.getItem(key);
    if (data)
      try {
        state = parse(data);
        whole = true;
        // The first version stays as it was, in case anything went missing.
        if (outdated(data)) shelf("readwrite").put(data, key + " version 1");
      } catch {
        // Work goes on, and what was there stays for a download.
        lost = data;
        shelf("readwrite").put(data, key + " unreadable");
      }
    // Without the state it belongs to, a common past would read as deletions.
    const common = await read(key + " shared");
    if (common && whole)
      try {
        base = parse(common);
      } catch {
        // Joining works without it.
      }
    settled();
  } catch {
    if (!db) failed();
  }
  const others = new BroadcastChannel("raumwerk " + key);
  others.onmessage = (ev: MessageEvent<State>) => heard(ev.data);
  return {
    state,
    // What this browser and the shared file last agreed on.
    base,
    agree(s: State, own: State) {
      if (!db) return;
      const store = shelf("readwrite");
      store.put(JSON.stringify(own), key);
      store.put(JSON.stringify(s), key + " shared");
      store.transaction.commit();
    },
    // The unreadable data was downloaded.
    release() {
      if (lost && db) {
        const store = shelf("readwrite");
        store.put(lost, key + " unreadable, downloaded");
        store.delete(key + " unreadable");
        store.transaction.commit();
      }
      lost = undefined;
      settled();
    },
    write(s: State) {
      if (!db) return;
      try {
        const tx = db.transaction("projects", "readwrite");
        tx.onabort = failed;
        tx.oncomplete = settled;
        tx.objectStore("projects").put(JSON.stringify(s), key);
        // Without this, closing the page right after saving loses the change.
        tx.commit();
      } catch {
        failed();
      }
      others.postMessage(s);
    },
  };
}

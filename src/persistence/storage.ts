import { label, unpack } from "./photos";
import { initial, outdated, parse, type State } from "./state";
export async function storage(
  key: string,
  // Reports a problem, or that saving works. Earlier data that cannot be read
  // is handed over.
  report: (problem?: string, unreadable?: string) => void,
  // Another tab saved something.
  heard: (s: State, from: State) => void,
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
  // Pictures lie beside the layouts, so an edit never writes them again.
  const pictures = new Map<string, string>();
  function keep(name: string, data: string) {
    if (pictures.has(name)) return;
    pictures.set(name, data);
    try {
      if (!db) return;
      const store = shelf("readwrite");
      store.transaction.onabort = failed;
      store.put(data, "photo " + name);
    } catch {
      failed();
    }
  }
  async function own(name: string) {
    const data =
      pictures.get(name) ??
      (db && (await read("photo " + name).catch(() => undefined)));
    if (data) pictures.set(name, data);
    return data;
  }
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
        const old = parse(data);
        state = unpack(old, keep);
        whole = true;
        if (state !== old) shelf("readwrite").put(JSON.stringify(state), key);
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
        base = unpack(parse(common), keep);
      } catch {
        // Joining works without it.
      }
    settled();
  } catch {
    // What could not be read must not be replaced.
    db = undefined;
    failed();
  }
  const others = new BroadcastChannel("raumwerk " + key);
  others.onmessage = (ev: MessageEvent<[State, State]>) => heard(...ev.data);
  // What this window saved last. Another one tells by it what changed.
  let last = state;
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
    // Returns the name of a new picture.
    keep(data: string) {
      const name = label(data);
      keep(name, data);
      return name;
    },
    adopt: (s: State) => unpack(s, keep),
    own,
    // From this browser, or from the shared folder.
    async photo(name: string) {
      const here = await own(name);
      if (here) return here;
      try {
        const got = await fetch("./live/photos/" + name, {
          // Vite answers requests for anything with the page.
          headers: { Accept: "image/jpeg,image/png,image/webp" },
        });
        if (!got.headers.get("Content-Type")?.startsWith("image/")) return;
        const blob = await got.blob();
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error!);
          reader.readAsDataURL(blob);
        });
        keep(name, data);
        return data;
      } catch {
        return undefined;
      }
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
    write(s: State, joined = false) {
      const from = last;
      last = s;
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
      if (!joined) others.postMessage([s, from]);
    },
  };
}

import { emptyState, validateState } from "./core.js";
const KEY = "semester-planner.v1";
/** @param {Pick<Storage,'getItem'|'setItem'>} storage */
export function createRepository(storage) {
  return {
    readRaw() {
      return storage.getItem(KEY) || "";
    },
    load() {
      const raw = storage.getItem(KEY);
      return raw ? validateState(JSON.parse(raw)) : emptyState();
    },
    /** @param {import('./models.js').State} state */
    save(state) {
      const safe = validateState(state);
      storage.setItem(KEY, JSON.stringify(safe));
    },
    /** @param {import('./models.js').State} state */
    export(state) {
      return JSON.stringify(validateState(state), null, 2);
    },
    /** @param {string} raw */
    import(raw) {
      if (raw.length > 5000000) throw Error("備份超過 5 MB，請確認檔案。");
      return validateState(JSON.parse(raw));
    },
  };
}

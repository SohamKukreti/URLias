import { defaultAliases } from "./builtIns.js";

/* ---------- shared alias and collection storage helpers ---------- */

// Runs one update at a time across the popup, the options page and the background
// script, so none of them can overwrite what another one is saving
function withStorageLock(operation) {
  return navigator.locks.request("urlias-storage", operation);
}

// Reads the given keys, lets `change` edit them, then saves them.
// Nothing is saved when `change` returns false. Resolves to the data.
function updateStorage(keys, change) {
  return withStorageLock(async () => {
    const data = await chrome.storage.sync.get(keys);
    for (const key of keys) {
      data[key] = data[key] || {};
    }
    if (change(data) !== false) {
      await chrome.storage.sync.set(data);
    }
    return data;
  });
}

// Resolves to the new aliases, or to null if the alias already exists
export async function addAlias(alias, url) {
  let exists = false;
  const { aliases } = await updateStorage(["aliases"], (data) => {
    exists = Object.hasOwn(data.aliases, alias);
    if (exists) return false;
    data.aliases[alias] = url;
  });
  return exists ? null : aliases;
}

export async function updateAliasUrl(alias, newUrl) {
  const { aliases } = await updateStorage(["aliases"], (data) => {
    if (data.aliases[alias] === newUrl) return false;
    data.aliases[alias] = newUrl;
  });
  return aliases;
}

// Also moves the usage count, so the alias keeps its statistics
export function renameAlias(oldAlias, newAlias) {
  return updateStorage(["aliases", "aliasUsage"], ({ aliases, aliasUsage }) => {
    if (!Object.hasOwn(aliases, oldAlias)) return false;
    aliases[newAlias] = aliases[oldAlias];
    delete aliases[oldAlias];

    if (Object.hasOwn(aliasUsage, oldAlias)) {
      aliasUsage[newAlias] = aliasUsage[oldAlias];
      delete aliasUsage[oldAlias];
    }
  });
}

export async function deleteAlias(alias) {
  const { aliases } = await updateStorage(["aliases"], (data) => {
    delete data.aliases[alias];
  });
  return aliases;
}

// Existing aliases are not overwritten
export async function addDefaultAliases() {
  let addedCount = 0;
  const { aliases } = await updateStorage(["aliases"], (data) => {
    for (const [alias, url] of Object.entries(defaultAliases)) {
      if (!Object.hasOwn(data.aliases, alias)) {
        data.aliases[alias] = url;
        addedCount++;
      }
    }
  });
  return { aliases, addedCount };
}

export async function saveCollection(name, aliasNames) {
  const { collections } = await updateStorage(["collections"], (data) => {
    data.collections[name] = aliasNames.join(",");
  });
  return collections;
}

export async function updateCollection(name, aliasesStr) {
  const { collections } = await updateStorage(["collections"], (data) => {
    data.collections[name] = aliasesStr;
  });
  return collections;
}

export async function renameCollection(oldName, newName) {
  const { collections } = await updateStorage(["collections"], (data) => {
    if (!Object.hasOwn(data.collections, oldName)) return false;
    data.collections[newName] = data.collections[oldName];
    delete data.collections[oldName];
  });
  return collections;
}

export async function deleteCollection(name) {
  const { collections } = await updateStorage(["collections"], (data) => {
    delete data.collections[name];
  });
  return collections;
}

export async function countAliasUse(alias) {
  const { aliasUsage } = await updateStorage(["aliasUsage"], (data) => {
    const count = Object.hasOwn(data.aliasUsage, alias) ? data.aliasUsage[alias] : 0;
    data.aliasUsage[alias] = count + 1;
  });
  return aliasUsage;
}

// Adds the backup to what is saved now. Entries in the backup win.
export function importBackup(backup) {
  return updateStorage(["aliases", "collections", "aliasUsage"], (data) => {
    for (const key of Object.keys(data)) {
      Object.assign(data[key], backup[key] || {});
    }
  });
}

export function resetUsage() {
  return withStorageLock(() => chrome.storage.sync.set({ aliasUsage: {} }));
}

export function resetAll() {
  return withStorageLock(() => chrome.storage.sync.clear());
}

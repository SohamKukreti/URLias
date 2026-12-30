import { defaultAliases } from "./builtIns.js";

/* ---------- shared alias and collection storage helpers ---------- */

// Updates run one after another, so a quick second edit cannot overwrite the first one
let lastUpdate = Promise.resolve();

// Reads the given keys, lets `change` edit them, then saves them.
// Nothing is saved when `change` returns false. Resolves to the data.
function updateStorage(keys, change) {
  const update = lastUpdate.then(async () => {
    const data = await chrome.storage.sync.get(keys);
    for (const key of keys) {
      data[key] = data[key] || {};
    }
    if (change(data) !== false) {
      await chrome.storage.sync.set(data);
    }
    return data;
  });
  lastUpdate = update.catch(() => {}); // one failed update must not block the next ones
  return update;
}

// Resolves to the new aliases, or to null if the alias already exists
export async function addAlias(alias, url) {
  let exists = false;
  const { aliases } = await updateStorage(["aliases"], (data) => {
    exists = Boolean(data.aliases[alias]);
    if (exists) return false;
    data.aliases[alias] = url;
  });
  return exists ? null : aliases;
}

export async function updateAliasUrl(alias, newUrl) {
  const { aliases } = await updateStorage(["aliases"], (data) => {
    if (!Object.hasOwn(data.aliases, alias)) return false;
    if (data.aliases[alias] === newUrl) return false;
    data.aliases[alias] = newUrl;
  });
  return aliases;
}

// Also moves the usage count, so the alias keeps its statistics
export function renameAlias(oldAlias, newAlias) {
  return updateStorage(["aliases", "aliasUsage"], ({ aliases, aliasUsage }) => {
    if (!aliases[oldAlias]) return false;
    aliases[newAlias] = aliases[oldAlias];
    delete aliases[oldAlias];

    if (aliasUsage[oldAlias]) {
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
      if (!data.aliases[alias]) {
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

export async function deleteCollection(name) {
  const { collections } = await updateStorage(["collections"], (data) => {
    delete data.collections[name];
  });
  return collections;
}

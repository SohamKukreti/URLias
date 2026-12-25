import { defaultAliases } from "./builtIns.js";

export const defaults = { aliases: {}, collections: {}, aliasUsage: {}, searchTrigger: "search" };

// Firefox shares this lock across the popup, options tab and background page.
export function withStorageLock(operation) {
  return navigator.locks.request("urlias-sync", operation);
}

// Read at save time so an open options tab doesn't replace newer popup data.
export async function updateMap(key, edit) {
  return withStorageLock(async () => {
    const data = await browser.storage.sync.get({ [key]: {} });
    const entries = new Map(Object.entries(data[key]));
    const result = edit(entries);
    await browser.storage.sync.set({ [key]: Object.fromEntries(entries) });
    return result;
  });
}

const INVALID_ALIAS_NAME = /[\s,]/;

export function validateAliasName(name) {
  if (!name || typeof name !== "string" || INVALID_ALIAS_NAME.test(name)) {
    throw new Error("Alias name cannot be empty or contain spaces or commas.");
  }
}

export function addAlias(alias, url) {
  return updateMap("aliases", (aliases) => {
    validateAliasName(alias);
    if (aliases.has(alias)) throw new Error(`Alias "${alias}" already exists.`);
    aliases.set(alias, url);
  });
}

export function loadDefaultAliases() {
  return updateMap("aliases", (aliases) => {
    const previousSize = aliases.size;
    for (const [name, url] of Object.entries(defaultAliases)) {
      if (!aliases.has(name)) aliases.set(name, url);
    }
    return aliases.size - previousSize;
  });
}

export async function renameAlias(oldName, newName) {
  return withStorageLock(async () => {
    validateAliasName(newName);
    const { aliases, collections, aliasUsage } = await browser.storage.sync.get(defaults);
    if (!Object.hasOwn(aliases, oldName)) throw new Error("Alias no longer exists.");
    if (Object.hasOwn(aliases, newName)) throw new Error(`Alias "${newName}" already exists.`);

    const renamed = { ...aliases, [newName]: aliases[oldName] };
    delete renamed[oldName];
    const changes = { aliases: renamed };
    if (Object.hasOwn(aliasUsage, oldName)) {
      changes.aliasUsage = { ...aliasUsage, [newName]: aliasUsage[oldName] };
      delete changes.aliasUsage[oldName];
    }

    // Only rename the command, keeping search terms and path arguments intact.
    const updated = Object.create(null);
    for (const [name, commands] of Object.entries(collections)) {
      const result = commands.split(",").map((command) =>
        command.replace(/^(\s*)(\S+)/, (match, space, key) =>
          key === oldName ? space + newName : match)
      ).join(",");
      if (result !== commands) {
        updated[name] = result;
      }
    }
    if (Object.keys(updated).length) changes.collections = { ...collections, ...updated };
    await browser.storage.sync.set(changes);
  });
}

export function validateBackup(data) {
  const isRecord = (value) => value && typeof value === "object" && !Array.isArray(value);
  if (!isRecord(data) || (!data.aliases && !data.collections)) {
    throw new Error("Invalid backup file format.");
  }
  for (const key of ["aliases", "collections", "aliasUsage"]) {
    if (!Object.hasOwn(data, key)) continue;
    if (!isRecord(data[key]) || Object.entries(data[key]).some(([name, value]) =>
      !name.trim() ||
      ((key === "aliases" || key === "aliasUsage") && INVALID_ALIAS_NAME.test(name)) ||
      (key === "aliasUsage"
        ? !Number.isSafeInteger(value) || value < 0
        : typeof value !== "string" || !value.trim())
    )) throw new Error(`Invalid ${key} in backup.`);
  }
}

export async function mergeBackup(data) {
  return withStorageLock(async () => {
    validateBackup(data);
    const latest = await browser.storage.sync.get(defaults);
    const changes = {};
    for (const key of ["aliases", "collections", "aliasUsage"]) {
      if (data[key]) changes[key] = { ...latest[key], ...data[key] };
    }
    await browser.storage.sync.set(changes);
  });
}

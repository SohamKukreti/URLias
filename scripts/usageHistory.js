/* ---------- dated usage history ---------- */

// Kept in chrome.storage.local, because sync storage is small and limits writes:
// { "2026-12-28": { aliases: { gh: 3 }, collections: { work: 1 } } }
const KEY = "usageHistory";
const KINDS = ["aliases", "collections"];
const DAYS_KEPT = 90;

// The user's local day, e.g. "2026-12-28". These keys sort by date.
function dayKey(daysAgo = 0) {
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  const pad = (number) => String(number).padStart(2, "0");
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

function usesOn(history, day, kind, name) {
  const uses = history[day]?.[kind] || {};
  return Object.hasOwn(uses, name) ? uses[name] : 0;
}

function addUses(history, day, kind, name, count) {
  history[day] = history[day] || {};
  history[day][kind] = history[day][kind] || {};
  history[day][kind][name] = usesOn(history, day, kind, name) + count;
}

// The background script and the options page can both write.
// The lock makes them take turns, so no use is lost.
function updateHistory(change) {
  return navigator.locks.request(KEY, async () => {
    const history = (await chrome.storage.local.get(KEY))[KEY] || {};
    change(history);
    const oldestDay = dayKey(DAYS_KEPT - 1);
    for (const day of Object.keys(history)) {
      if (day < oldestDay) delete history[day];
    }
    await chrome.storage.local.set({ [KEY]: history });
    return history;
  });
}

// Deletes the days that are too old, then resolves to the rest
export function loadHistory() {
  return updateHistory(() => {});
}

// Never rejects, so callers can open the site without waiting for this
export async function recordUse(kind, name) {
  try {
    await updateHistory((history) => addUses(history, dayKey(), kind, name, 1));
  } catch (error) {
    console.error("Error saving usage history:", error);
  }
}

export function renameInHistory(kind, oldName, newName) {
  return updateHistory((history) => {
    for (const day of Object.keys(history)) {
      const count = usesOn(history, day, kind, oldName);
      if (!count) continue;
      addUses(history, day, kind, newName, count);
      delete history[day][kind][oldName];
    }
  });
}

export function clearHistory() {
  return updateHistory((history) => {
    for (const day of Object.keys(history)) delete history[day];
  });
}

// Keeps the higher count for each day, so importing a backup twice does not
// count anything twice. Skips anything in the file that is not a valid count.
export function importHistory(imported) {
  return updateHistory((history) => {
    for (const [day, kinds] of Object.entries(imported || {})) {
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || day > dayKey()) continue;
      for (const kind of KINDS) {
        for (const [name, count] of Object.entries(kinds?.[kind] || {})) {
          if (!Number.isInteger(count)) continue;
          const missing = count - usesOn(history, day, kind, name);
          if (missing > 0) addUses(history, day, kind, name, missing);
        }
      }
    }
  });
}

/* ---------- statistics ---------- */

// Alias uses per day, oldest day first. Days without any use are included.
export function usesPerDay(history, numberOfDays) {
  const days = [];
  for (let daysAgo = numberOfDays - 1; daysAgo >= 0; daysAgo--) {
    const day = dayKey(daysAgo);
    const counts = Object.values(history[day]?.aliases || {});
    days.push({ day, count: counts.reduce((sum, count) => sum + count, 0) });
  }
  return days;
}

// The last day the alias was used, or null if no day is saved
export function lastUsed(history, alias) {
  const days = Object.keys(history).filter((day) => usesOn(history, day, "aliases", alias));
  return days.sort().at(-1) || null;
}

// Only looks at the given collections, so deleted ones are not listed
export function mostUsedCollections(history, names, limit = 5) {
  return names
    .map((name) => ({
      name,
      count: Object.keys(history).reduce((sum, day) => sum + usesOn(history, day, "collections", name), 0),
    }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

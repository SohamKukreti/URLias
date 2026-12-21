import { defaults, renameAlias, updateMap } from "./storage.js";

export function createRow(type, name, value, usage = 0) {
  const row = document.getElementById(type + "-template").content.firstElementChild.cloneNode(true);
  for (const element of row.querySelectorAll("[data-" + type + "]")) {
    element.dataset[type] = name;
  }
  row.querySelector("." + type + "-name").textContent = name;
  row.querySelector(type === "alias" ? ".alias-url" : ".collection-aliases").textContent = value;
  const count = row.querySelector(".alias-usage");
  if (count) count.textContent = `Used ${usage} times`;
  return row;
}

// Apply changed keys only, so unrelated updates leave form inputs intact.
export function watchStorage(render, notify) {
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    const data = {};
    for (const key of Object.keys(defaults)) {
      if (changes[key]) data[key] = changes[key].newValue ?? defaults[key];
    }
    render(data);
  });
  browser.storage.sync.get(defaults).then(render).catch((error) => {
    notify("Could not load settings: " + error.message);
  });
}

export async function save(operation, notify, message) {
  try {
    await operation;
    if (message) notify(message);
    return true;
  } catch (error) {
    notify("Could not save: " + error.message);
    return false;
  }
}

export function bindAliasEdits(list, showNotification) {
  list.querySelectorAll(".alias-url").forEach((div) => {
    const original = div.textContent;
    div.addEventListener("blur", async () => {
      const alias = div.dataset.alias;
      const url = div.textContent.trim();
      if (url === original) return;
      if (!url || !await save(updateMap("aliases", (aliases) => {
        if (!aliases.has(alias)) throw new Error("Alias no longer exists.");
        aliases.set(alias, url);
      }), showNotification)) div.textContent = original;
    });
  });

  list.querySelectorAll(".alias-name").forEach((div) => {
    div.addEventListener("blur", async () => {
      const oldName = div.dataset.alias;
      const name = div.textContent.trim();
      if (name === oldName) return;
      if (!name || !await save(renameAlias(oldName, name), showNotification)) {
        div.textContent = oldName;
      }
    });
  });
}

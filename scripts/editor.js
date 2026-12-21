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
  let pending = {};
  function flush() {
    if (document.activeElement?.isContentEditable || !Object.keys(pending).length) return;
    const data = pending;
    pending = {};
    render(data);
  }

  // Let focus settle first. Tabbing to another editable field keeps its draft.
  document.addEventListener("focusout", () => setTimeout(flush, 0));
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const key of Object.keys(defaults)) {
      if (changes[key]) pending[key] = changes[key].newValue ?? defaults[key];
    }
    flush();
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
  for (const field of list.querySelectorAll("[contenteditable]")) {
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        field.blur();
      }
    });
  }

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

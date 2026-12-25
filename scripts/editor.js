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
    const result = await operation;
    if (message) notify(typeof message === "function" ? message(result) : message);
    return true;
  } catch (error) {
    notify("Could not save: " + error.message);
    return false;
  }
}

export function bindAliasEdits(list, notify, onEdit) {
  bindEdits(list, "alias", notify, (alias, value, rename) => {
    if (rename) return renameAlias(alias, value);
    return updateMap("aliases", (aliases) => {
      if (!aliases.has(alias)) throw new Error("Alias no longer exists.");
      aliases.set(alias, value);
    });
  }, onEdit);
}

const pendingByRow = new WeakMap();

export async function waitForRow(element, type) {
  const row = element.closest("." + type + "-entry");
  if (row) {
    let pending;
    while (pending !== pendingByRow.get(row)) {
      pending = pendingByRow.get(row);
      await pending;
    }
  }
  return element.dataset[type];
}

// Edits in a row can continue while a redraw is deferred. Resolve its name
// after the previous save, so tabbing from a rename into the URL works.
export function bindEdits(list, type, notify, write, onEdit) {
  const label = type === "alias" ? "Alias" : "Collection";
  for (const row of list.querySelectorAll("." + type + "-entry")) {
    let pending = Promise.resolve();
    pendingByRow.set(row, pending);
    for (const field of row.querySelectorAll("[contenteditable]")) {
      let saved = field.textContent;
      const rename = field.classList.contains(type + "-name");
      if (!rename && onEdit) {
        field.addEventListener("input", () => {
          onEdit(field.dataset[type], field.textContent.trim(), "input");
        });
      }
      field.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          field.blur();
        }
      });
      field.addEventListener("blur", () => {
        const value = field.textContent.trim();
        pending = pending.then(async () => {
          if (value === saved) {
            if (!rename) onEdit?.(field.dataset[type], value, "settled");
            return;
          }
          const name = field.dataset[type];
          const message = rename
            ? `${label} renamed from "${name}" to "${value}"!`
            : type === "alias" ? `Alias "${name}" updated!` : `Collection '${name}' updated!`;
          if (!value || !await save(write(name, value, rename), notify, message)) {
            if (field.textContent.trim() === value) field.textContent = saved;
            if (!rename) onEdit?.(name, value, "settled");
            return;
          }
          saved = value;
          if (rename) {
            for (const element of row.querySelectorAll("[data-" + type + "]")) {
              element.dataset[type] = value;
            }
            onEdit?.(name, value, "renamed");
          } else {
            onEdit?.(name, value, "settled");
          }
        });
        pendingByRow.set(row, pending);
      });
    }
  }
}

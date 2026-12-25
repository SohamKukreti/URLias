import { createCollectionEditor } from "./collectionEditor.js";
import { addAlias, loadDefaultAliases, updateMap } from "./storage.js";
import { bindAliasEdits, createRow, save, waitForRow, watchStorage } from "./editor.js";

document.addEventListener("DOMContentLoaded", function () {
  const aliasForm = document.getElementById("alias-form");
  const aliasInput = document.getElementById("alias");
  const urlInput = document.getElementById("url");
  const aliasList = document.getElementById("alias-list");

  const loadDefaultsBtn = document.getElementById("load-defaults-btn");
  const optionsBtn = document.getElementById("options-btn");

  // Options button event listener
  optionsBtn.addEventListener("click", function () {
    browser.runtime.openOptionsPage();
  });

  loadDefaultsBtn.addEventListener("click", function () {
    save(loadDefaultAliases(), showNotification, "Loaded default aliases successfully");
  });

  const searchInput = document.getElementById("search-aliases");
  let currentAliases = {};
  // Keep unsaved URL edits here and mirror them to the background page over a
  // port so closing the popup by clicking the web page still saves them.
  const pendingUrlEdits = {};
  let editPort = null;
  let closing = false;
  window.addEventListener("pagehide", () => { closing = true; });

  function sendPendingUrlEdits() {
    if (closing) return;
    if (!editPort) {
      editPort = browser.runtime.connect({ name: "popup-url-edits" });
      editPort.onDisconnect.addListener(() => {
        editPort = null;
        if (!closing && Object.keys(pendingUrlEdits).length) sendPendingUrlEdits();
      });
    }
    editPort.postMessage(pendingUrlEdits);
  }

  function handleUrlEdit(alias, value, event) {
    if (event === "input") {
      if (value) pendingUrlEdits[alias] = value;
      else delete pendingUrlEdits[alias];
    } else if (event === "settled") {
      if (!Object.hasOwn(pendingUrlEdits, alias) || pendingUrlEdits[alias] !== value) return;
      delete pendingUrlEdits[alias];
    } else if (event === "renamed") {
      if (!Object.hasOwn(pendingUrlEdits, alias)) return;
      if (!Object.hasOwn(pendingUrlEdits, value)) pendingUrlEdits[value] = pendingUrlEdits[alias];
      delete pendingUrlEdits[alias];
    }
    sendPendingUrlEdits();
  }

  function filterAliases(searchTerm) {
    const filteredEntries = Object.entries(currentAliases).filter(
      ([alias, url]) => {
        const search = searchTerm.toLowerCase();
        return (
          alias.toLowerCase().includes(search) ||
          url.toLowerCase().includes(search)
        );
      },
    );

    displayAliases(Object.fromEntries(filteredEntries));
  }

  searchInput.addEventListener("input", (e) => {
    filterAliases(e.target.value.trim());
  });

  function displayAliases(aliases) {
    aliasList.innerHTML = "";

    if (Object.keys(aliases).length === 0) {
      aliasList.textContent = "No aliases found.";
      return;
    }

    for (const [alias, url] of Object.entries(aliases)) {
      const div = createRow("alias", alias, url);
      aliasList.appendChild(div);
    }

    // Add event listeners for delete buttons and editable fields
    addEventListeners();
  }

  function addEventListeners() {
    document.querySelectorAll(".delete-btn").forEach((button) => {
      button.addEventListener("click", async (e) => {
        const alias = await waitForRow(e.currentTarget, "alias");
        deleteAlias(alias);
      });
    });

    bindAliasEdits(aliasList, showNotification, handleUrlEdit);
  }

  async function saveAlias(event) {
    event.preventDefault();

    const alias = aliasInput.value.trim();
    const url = urlInput.value.trim();

    if (!alias || !url) {
      showNotification("Please fill in both fields.");
      return;
    }

    if (await save(addAlias(alias, url), showNotification, `Alias "${alias}" added!`)) {
      aliasInput.value = "";
      urlInput.value = "";
    }
  }

  async function deleteAlias(alias) {
    if (await showConfirm(`Are you sure you want to delete the alias "${alias}"?`)) {
      if (await save(updateMap("aliases", (aliases) => aliases.delete(alias)),
        showNotification, `Alias "${alias}" deleted!`)) {
        if (Object.hasOwn(pendingUrlEdits, alias)) {
          delete pendingUrlEdits[alias];
          sendPendingUrlEdits();
        }
      }
    }
  }

  aliasForm.addEventListener("submit", saveAlias);

  // --- Search Trigger Logic ---
  const searchTriggerInput = document.getElementById("search-trigger");
  const saveSearchTriggerBtn = document.getElementById("save-search-trigger");

  saveSearchTriggerBtn.addEventListener("click", function () {
    const trigger = searchTriggerInput.value.trim();
    if (!trigger) {
      showNotification("Search trigger word cannot be empty.");
      return;
    }
    save(browser.storage.sync.set({ searchTrigger: trigger }), showNotification,
      `Search trigger word set to '${trigger}'!`);
  });


  // --- Collections Section Logic ---
  const collectionsList = document.getElementById("collections-list");
  let collections = {};

  const collectionEditor = createCollectionEditor({
    getAliases: () => currentAliases,
    notify: showNotification,
    addPlaceholder: "Click to add alias...",
    highlightSaved: true
  });

  function renderCollectionsList() {
    collectionsList.innerHTML = "";
    const entries = Object.entries(collections);
    if (!entries.length) {
      collectionsList.innerHTML = "<div>No collections yet.</div>";
      return;
    }
    for (const [name, aliasesStr] of entries) {
      const div = document.createElement("div");
      div.className = "collection-entry";
      const nameSpan = document.createElement("span");
      nameSpan.className = "collection-name";
      nameSpan.textContent = name;
      const aliasesSpan = document.createElement("span");
      aliasesSpan.className = "collection-aliases";
      aliasesSpan.textContent = aliasesStr;
      const actions = document.createElement("div");
      actions.className = "collection-actions";
      const delBtn = document.createElement("button");
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async function () {
        if (await showConfirm(`Delete collection '${name}'?`)) {
          await save(updateMap("collections", (items) => items.delete(name)),
            showNotification, `Collection '${name}' deleted`);
        }
      });
      actions.appendChild(delBtn);
      div.appendChild(nameSpan);
      div.appendChild(aliasesSpan);
      div.appendChild(actions);
      collectionsList.appendChild(div);
    }
  }

  watchStorage((data) => {
    if (data.aliases) {
      currentAliases = data.aliases;
      filterAliases(searchInput.value.trim());
      collectionEditor.refreshSuggestions();
    }
    if (data.collections) {
      collections = data.collections;
      renderCollectionsList();
    }
    if (data.searchTrigger) searchTriggerInput.value = data.searchTrigger;
  }, showNotification);

  function showNotification(message) {
    const notification = document.createElement("div");
    notification.className = "toast";
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => notification.remove(), 3000);
  }
  function showConfirm(message) {
    return new Promise((resolve) => {
      const box = document.createElement("dialog");
      box.className = "confirm-box";
      box.setAttribute("aria-label", "Confirmation");

      const text = document.createElement("p");
      text.textContent = message;

      const actions = document.createElement("div");
      actions.className = "confirm-actions";

      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.textContent = "Cancel";

      const confirmButton = document.createElement("button");
      confirmButton.type = "button";
      confirmButton.textContent = "Confirm";

      let settled = false;
      function finish(confirmed) {
        if (settled) return;
        settled = true;
        box.close();
        box.remove();
        resolve(confirmed);
      }

      cancel.addEventListener("click", () => finish(false));
      confirmButton.addEventListener("click", () => finish(true));
      box.addEventListener("cancel", (event) => {
        event.preventDefault();
        finish(false);
      });

      actions.append(cancel, confirmButton);
      box.append(text, actions);
      document.body.append(box);
      box.showModal();
      cancel.focus();
    });
  }
});

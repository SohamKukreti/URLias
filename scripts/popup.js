import { createCollectionEditor } from "./collectionEditor.js";
import * as storage from "./storage.js";

document.addEventListener("DOMContentLoaded", function () {
  const aliasForm = document.getElementById("alias-form");
  const aliasInput = document.getElementById("alias");
  const urlInput = document.getElementById("url");
  const aliasList = document.getElementById("alias-list");

  const loadDefaultsBtn = document.getElementById("load-defaults-btn");
  const optionsBtn = document.getElementById("options-btn");

  // Options button event listener
  optionsBtn.addEventListener("click", function () {
    chrome.runtime.openOptionsPage();
  });

  loadDefaultsBtn.addEventListener("click", async function () {
    await storage.addDefaultAliases();
    loadAliases();
    showNotification("Loaded default aliases successfully");
  });

  const searchInput = document.getElementById("search-aliases");
  let currentAliases = {};
  const pendingUrlEdits = {};
  let editPort = null;
  function sendPendingUrlEdits() {
  if (!editPort) {
    editPort = chrome.runtime.connect({ name: "popup-url-edits" });

    editPort.onDisconnect.addListener(() => {
      editPort = null;
      if (Object.keys(pendingUrlEdits).length) sendPendingUrlEdits();
    });
  }

  editPort.postMessage(pendingUrlEdits);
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
      const div = document.createElement("div");
      div.className = "alias-entry";
      div.innerHTML = `
        <div class="alias-name" contenteditable="true" data-alias="${alias}">${alias}</div>:
        <div class="alias-url" contenteditable="true" data-alias="${alias}">${url}</div>
        <div class="alias-actions">
          <button data-alias="${alias}" class="delete-btn">Delete</button>
        </div>
      `;
      aliasList.appendChild(div);
    }

    // Add event listeners for delete buttons and editable fields
    addEventListeners();
  }

  function addEventListeners() {
    document.querySelectorAll(".delete-btn").forEach((button) => {
      button.addEventListener("click", (e) => {
        const alias = e.target.getAttribute("data-alias");
        deleteAlias(alias);
      });
    });

    document.querySelectorAll(".alias-url").forEach((div) => {
      div.addEventListener("input", (e) => {
        const alias = e.target.getAttribute("data-alias");
        const newUrl = e.target.textContent.trim();
        if (newUrl) pendingUrlEdits[alias] = newUrl;
        else delete pendingUrlEdits[alias];
        sendPendingUrlEdits();
      });

      div.addEventListener("blur", async (e) => {
        const alias = e.target.getAttribute("data-alias");
        if (!Object.hasOwn(pendingUrlEdits, alias)) return;
        await storage.updateAliasUrl(alias, pendingUrlEdits[alias]);
        delete pendingUrlEdits[alias];
        sendPendingUrlEdits();
      });

      div.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          div.blur();
        }
      });
    });

    document.querySelectorAll(".alias-name").forEach((div) => {
      div.addEventListener("blur", (e) => {
        const oldAlias = e.target.getAttribute("data-alias");
        const newAlias = e.target.textContent.trim();
        if (!newAlias || newAlias === oldAlias) return;
        if (currentAliases[newAlias]) {
          showNotification(`Alias "${newAlias}" already exists.`);
          e.target.textContent = oldAlias;
          return;
        }
        renameAlias(oldAlias, newAlias);
      });
    });
  }

  function loadAliases() {
    chrome.storage.sync.get("aliases", (data) => {
      currentAliases = data.aliases || {};
      displayAliases(currentAliases);
      collectionEditor.render();
    });
  }

  async function saveAlias(event) {
    event.preventDefault();

    const alias = aliasInput.value.trim();
    const url = urlInput.value.trim();

    if (!alias || !url) {
      showNotification("Please fill in both fields.");
      return;
    }

    if (!(await storage.addAlias(alias, url))) {
      showNotification(`Alias "${alias}" already exists.`);
      return;
    }

    aliasInput.value = "";
    urlInput.value = "";
    loadAliases();
  }

  async function deleteAlias(alias) {
    if (
      await showConfirm(`Are you sure you want to delete the alias "${alias}"?`)
    ) {
      await storage.deleteAlias(alias);
      loadAliases();
    }
  }

  async function renameAlias(oldAlias, newAlias) {
    await storage.renameAlias(oldAlias, newAlias);
    loadAliases();
  }

  aliasForm.addEventListener("submit", saveAlias);
  loadAliases();

  // --- Search Trigger Logic ---
  const searchTriggerInput = document.getElementById("search-trigger");
  const saveSearchTriggerBtn = document.getElementById("save-search-trigger");

  function loadSearchTrigger() {
    chrome.storage.sync.get("searchTrigger", (data) => {
      searchTriggerInput.value = data.searchTrigger || "search";
    });
  }

  saveSearchTriggerBtn.addEventListener("click", function () {
    const trigger = searchTriggerInput.value.trim();
    if (!trigger) {
      showNotification("Search trigger word cannot be empty.");
      return;
    }
    chrome.storage.sync.set({ searchTrigger: trigger }, () => {
      showNotification(`Search trigger word set to '${trigger}'!`);
    });
  });

  loadSearchTrigger();

  // --- Collections Section Logic ---
  const collectionsList = document.getElementById("collections-list");
  let collections = {};

  const collectionEditor = createCollectionEditor({
    getAliases: () => currentAliases,
    notify: showNotification,
    addPlaceholder: "Click to add alias...",
    highlightSaved: true,
    onSaved: (name) => {
      showNotification(`Collection '${name}' saved!`);
      loadCollections();
    },
  });

  function loadCollections() {
    chrome.storage.sync.get("collections", (data) => {
      collections = data.collections || {};
      renderCollectionsList();
    });
  }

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
          await storage.deleteCollection(name);
          loadCollections();
          showNotification(`Collection '${name}' deleted`);
        }
      });
      actions.appendChild(delBtn);
      div.appendChild(nameSpan);
      div.appendChild(aliasesSpan);
      div.appendChild(actions);
      collectionsList.appendChild(div);
    }
  }

  loadCollections();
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

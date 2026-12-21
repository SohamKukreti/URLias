import { addAlias, loadDefaultAliases, updateMap, defaults, mergeBackup, validateBackup, withStorageLock } from "./storage.js";
import { bindAliasEdits, createRow, save, watchStorage } from "./editor.js";
import { handleAlias, handleCollection } from "./utility.js";

document.addEventListener("DOMContentLoaded", function () {
  // DOM Elements
  const aliasForm = document.getElementById("alias-form");
  const aliasInput = document.getElementById("alias");
  const urlInput = document.getElementById("url");
  const aliasList = document.getElementById("alias-list");
  const searchInput = document.getElementById("search-aliases");
  const sortSelect = document.getElementById("sort-aliases");

  const loadDefaultsBtn = document.getElementById("load-defaults-btn");
  const exportBtn = document.getElementById("export-btn");
  const importBtn = document.getElementById("import-btn");
  const importFile = document.getElementById("import-file");

  const searchTriggerInput = document.getElementById("search-trigger");
  const saveSearchTriggerBtn = document.getElementById("save-search-trigger");

  const collectionForm = document.getElementById("collection-form");
  const collectionNameInput = document.getElementById("collection-name");
  const collectionAliasesInput = document.getElementById("collection-aliases-input");
  const collectionAliasesHidden = document.getElementById("collection-aliases");
  const collectionsList = document.getElementById("collections-list");

  const totalAliasesSpan = document.getElementById("total-aliases");
  const totalCollectionsSpan = document.getElementById("total-collections");
  const mostUsedAliasSpan = document.getElementById("most-used-alias");
  const resetUsageBtn = document.getElementById("reset-usage-btn");
  const resetAllBtn = document.getElementById("reset-all-btn");

  // State
  let currentAliases = {};
  let currentCollections = {};
  let currentUsage = {};
  let selectedAliases = [];

  renderHashtagInput();
  watchStorage((data) => {
    if (data.aliases) currentAliases = data.aliases;
    if (data.aliasUsage) currentUsage = data.aliasUsage;
    if (data.collections) {
      currentCollections = data.collections;
      displayCollections();
    }
    if (data.aliases || data.aliasUsage) displayAliases();
    if (data.searchTrigger) loadSettings(data);
    updateStatistics();
  }, showNotification);

  // Event Listeners
  aliasForm.addEventListener("submit", saveAlias);
  searchInput.addEventListener("input", displayAliases);
  sortSelect.addEventListener("change", displayAliases);
  loadDefaultsBtn.addEventListener("click", loadDefaults);
  exportBtn.addEventListener("click", exportData);
  importBtn.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", importData);

  saveSearchTriggerBtn.addEventListener("click", saveSearchTrigger);

  collectionForm.addEventListener("submit", saveCollection);
  resetUsageBtn.addEventListener("click", resetUsage);
  resetAllBtn.addEventListener("click", resetAllData);

  // Functions
  function displayAliases() {
    aliasList.innerHTML = "";

    const sortedAliases = getSortedAliases();
    if (!sortedAliases.length) {
      aliasList.innerHTML = '<div class="empty-state">No aliases found.</div>';
      return;
    }

    for (const [alias, url] of sortedAliases) {
      const usage = currentUsage[alias] || 0;
      const div = createRow("alias", alias, url, usage);
      aliasList.appendChild(div);
    }

    addAliasEventListeners();
  }

  function getSortedAliases() {
    const query = searchInput.value.trim().toLowerCase();
    const entries = Object.entries(currentAliases).filter(([name, url]) =>
      name.toLowerCase().includes(query) || url.toLowerCase().includes(query)
    );
    const sortMode = sortSelect.value;

    switch (sortMode) {
      case "usage":
        return entries.sort((a, b) => (currentUsage[b[0]] || 0) - (currentUsage[a[0]] || 0));
      case "recent":
        // For now, just reverse alphabetical - could be enhanced with timestamps
        return entries.sort((a, b) => b[0].localeCompare(a[0]));
      case "alphabetical":
      default:
        return entries.sort((a, b) => a[0].localeCompare(b[0]));
    }
  }

  function addAliasEventListeners() {
    // Delete buttons
    document.querySelectorAll(".delete-btn").forEach((button) => {
      button.addEventListener("click", (e) => {
        const alias = e.target.getAttribute("data-alias");
        deleteAlias(alias);
      });
    });

    // Test buttons
    document.querySelectorAll(".test-btn").forEach((button) => {
      button.addEventListener("click", (e) => {
        const alias = e.target.getAttribute("data-alias");
        handleAlias(alias, currentAliases, "search", "newBackgroundTab");
      });
    });

    // Editable fields
    bindAliasEdits(aliasList, showNotification);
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
      await save(updateMap("aliases", (aliases) => aliases.delete(alias)),
        showNotification, `Alias "${alias}" deleted!`);
    }
  }

  async function loadDefaults() {
    if (await showConfirm("This will add default aliases. Existing aliases will not be overwritten. Continue?")) {
      await save(loadDefaultAliases(), showNotification, "Loaded default aliases!");
    }
  }

  async function exportData() {
    let exportData;
    try {
      const { aliases, collections, aliasUsage } = await browser.storage.sync.get(defaults);
      exportData = { aliases, collections, aliasUsage, exportDate: new Date().toISOString(), version: "1.5" };
    } catch (error) {
      showNotification("Could not export: " + error.message);
      return;
    }

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `urlias-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showNotification("Data exported successfully!");
  }

  async function importData(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function (e) {
      try {
        const importData = JSON.parse(e.target.result);

        validateBackup(importData);

        const confirmMessage = `Import data from backup?\n\n` +
          `Aliases: ${Object.keys(importData.aliases || {}).length}\n` +
          `Collections: ${Object.keys(importData.collections || {}).length}\n` +
          `Export Date: ${importData.exportDate || 'Unknown'}\n\n` +
          `This will merge with existing data.`;

        if (await showConfirm(confirmMessage)) {
          await save(mergeBackup(importData), showNotification, "Data imported successfully!");
        }
      } catch (error) {
        showNotification("Error reading backup file: " + error.message);
      }
    };
    reader.readAsText(file);

    // Reset file input
    event.target.value = '';
  }

  function loadSettings(data) {
    searchTriggerInput.value = data.searchTrigger || "search";
  }

  function saveSearchTrigger() {
    const trigger = searchTriggerInput.value.trim();
    if (!trigger) {
      showNotification("Search trigger word cannot be empty.");
      return;
    }
    save(browser.storage.sync.set({ searchTrigger: trigger }), showNotification,
      `Search trigger word set to '${trigger}'!`);
  }

  // Collection functions (simplified from popup.js)
  function renderHashtagInput() {
    collectionAliasesInput.innerHTML = "";
    selectedAliases.forEach((alias, idx) => {
      const tag = document.createElement("span");
      tag.className = "hashtag-tag";
      tag.textContent = alias;

      const remove = document.createElement("span");
      remove.className = "remove-tag";
      remove.textContent = "×";
      remove.addEventListener("click", (e) => {
        e.stopPropagation();
        selectedAliases = selectedAliases.filter(a => a !== alias);
        renderHashtagInput();
        updateHiddenAliases();
      });
      tag.appendChild(remove);
      collectionAliasesInput.appendChild(tag);
    });

    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = selectedAliases.length ? "Add another alias..." : "Type alias name...";
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && this.value.trim()) {
        e.preventDefault();
        addAliasTag(this.value.trim());
        this.value = "";
      } else if (e.key === "Backspace" && !this.value && selectedAliases.length) {
        selectedAliases.pop();
        renderHashtagInput();
        updateHiddenAliases();
      }
    });
    collectionAliasesInput.appendChild(input);
  }

  function addAliasTag(alias) {
    if (!selectedAliases.includes(alias)) {
      selectedAliases.push(alias);
      renderHashtagInput();
      updateHiddenAliases();
    }
  }

  function updateHiddenAliases() {
    collectionAliasesHidden.value = selectedAliases.join(",");
  }

  async function saveCollection(e) {
    e.preventDefault();
    const name = collectionNameInput.value.trim();
    if (!name) {
      showNotification("Collection name required");
      return;
    }
    if (!selectedAliases.length) {
      showNotification("Add at least one alias to the collection");
      return;
    }

    const commands = selectedAliases.join(",");
    if (await save(updateMap("collections", (items) => items.set(name, commands)),
      showNotification, `Collection '${name}' saved!`)) {
      collectionNameInput.value = "";
      selectedAliases = [];
      renderHashtagInput();
      updateHiddenAliases();
    }
  }

  function displayCollections() {
    collectionsList.innerHTML = "";
    const entries = Object.entries(currentCollections);

    if (!entries.length) {
      collectionsList.innerHTML = '<div class="empty-state">No collections yet.</div>';
      return;
    }

    for (const [name, aliasesStr] of entries) {
      const div = createRow("collection", name, aliasesStr);
      collectionsList.appendChild(div);
    }

    addCollectionEventListeners();
  }

  function addCollectionEventListeners() {
    document.querySelectorAll(".delete-collection-btn").forEach((button) => {
      button.addEventListener("click", async (e) => {
        const name = e.target.getAttribute("data-collection");
        if (await showConfirm(`Delete collection '${name}'?`)) {
          await save(updateMap("collections", (items) => items.delete(name)),
            showNotification, `Collection '${name}' deleted!`);
        }
      });
    });

    document.querySelectorAll(".test-collection-btn").forEach((button) => {
      button.addEventListener("click", async (e) => {
        const name = e.target.getAttribute("data-collection");
        const collection = currentCollections[name];

        try {
          await handleCollection(collection, currentAliases, searchTriggerInput.value);
          showNotification(`Opened collection '${name}'`);
        } catch (error) {
          console.error('Error opening collection:', error);
          showNotification(`Error opening collection: ${error.message}`);
        }
      });
    });

    for (const field of document.querySelectorAll(".collection-name, .collection-aliases")) {
      field.addEventListener("blur", async () => {
        const name = field.dataset.collection;
        const rename = field.classList.contains("collection-name");
        const original = rename ? name : currentCollections[name];
        const value = field.textContent.trim();
        if (value === original) return;
        if (!value || !await save(updateMap("collections", (items) => {
          if (!items.has(name)) throw new Error("Collection no longer exists.");
          if (rename) {
            if (items.has(value)) throw new Error("Collection already exists.");
            items.set(value, items.get(name));
            items.delete(name);
          } else {
            items.set(name, value);
          }
        }), showNotification)) field.textContent = original;
      });
    }
  }

function updateStatistics() {
  totalAliasesSpan.textContent = Object.keys(currentAliases).length;
  totalCollectionsSpan.textContent = Object.keys(currentCollections).length;

  const mostUsed = Object.entries(currentUsage)
    .sort((a, b) => b[1] - a[1])[0];

  mostUsedAliasSpan.textContent = mostUsed ?
    `${mostUsed[0]} (${mostUsed[1]} times)` :
    "None";
}

async function resetUsage() {
  if (await showConfirm("Reset all usage statistics? This cannot be undone.")) {
    await save(withStorageLock(() => browser.storage.sync.set({ aliasUsage: {} })), showNotification, "Usage statistics reset!");
  }
}

async function resetAllData() {
  const confirmText = "DELETE ALL DATA";
  const userInput = prompt(
    `This will delete ALL aliases, collections, and settings!\n\n` +
    `Type "${confirmText}" to confirm this action:`
  );

  if (userInput === confirmText) {
    if (await save(withStorageLock(() => browser.storage.sync.clear()), showNotification, "All data has been reset!")) {
      selectedAliases = [];
      renderHashtagInput();
      updateHiddenAliases();
    }
  }
}

function showNotification(message) {
  // Create a simple notification
  const notification = document.createElement('div');
  notification.className = "toast";
  notification.textContent = message;
  document.body.appendChild(notification);

  setTimeout(() => {
    if (notification.parentNode) {
      notification.parentNode.removeChild(notification);
    }
  }, 3000);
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

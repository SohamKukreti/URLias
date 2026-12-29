import { createCollectionEditor } from "./collectionEditor.js";
import * as storage from "./storage.js";
import * as usageHistory from "./usageHistory.js";
import { handleAlias } from "./utility.js";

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

  const collectionsList = document.getElementById("collections-list");

  const totalAliasesSpan = document.getElementById("total-aliases");
  const totalCollectionsSpan = document.getElementById("total-collections");
  const mostUsedAliasSpan = document.getElementById("most-used-alias");
  const historyRangeSelect = document.getElementById("history-range");
  const historyTotalSpan = document.getElementById("history-total");
  const historyChart = document.getElementById("history-chart");
  const topCollectionsList = document.getElementById("top-collections");
  const resetUsageBtn = document.getElementById("reset-usage-btn");
  const resetAllBtn = document.getElementById("reset-all-btn");

  // State
  let currentAliases = {};
  let currentCollections = {};
  let currentUsage = {};
  let currentHistory = {};

  const collectionEditor = createCollectionEditor({
    getAliases: () => currentAliases,
    notify: showNotification,
    onSaved: (name, collections) => {
      currentCollections = collections;
      showNotification(`Collection '${name}' saved!`);
      displayCollections();
      updateStatistics();
    }
  });

  // Load all data on startup
  loadAllData();

  // Event Listeners
  aliasForm.addEventListener("submit", saveAlias);
  searchInput.addEventListener("input", handleSearch);
  sortSelect.addEventListener("change", handleSort);
  loadDefaultsBtn.addEventListener("click", loadDefaults);
  exportBtn.addEventListener("click", exportData);
  importBtn.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", importData);

  saveSearchTriggerBtn.addEventListener("click", saveSearchTrigger);

  historyRangeSelect.addEventListener("change", displayUsageChart);
  resetUsageBtn.addEventListener("click", resetUsage);
  resetAllBtn.addEventListener("click", resetAllData);

  // Functions
  async function loadAllData() {
    try {
      const data = await chrome.storage.sync.get([
        "aliases", "collections", "aliasUsage", "searchTrigger"
      ]);

      currentAliases = data.aliases || {};
      currentCollections = data.collections || {};
      currentUsage = data.aliasUsage || {};
      currentHistory = await usageHistory.loadHistory();

      displayAliases();
      displayCollections();
      loadSettings(data);
      updateStatistics();
      collectionEditor.render();
    } catch (error) {
      console.error("Error loading data:", error);
    }
  }

  function displayAliases() {
    aliasList.innerHTML = "";

    if (Object.keys(currentAliases).length === 0) {
      aliasList.innerHTML = '<div class="empty-state">No aliases found. Add some aliases to get started!</div>';
      return;
    }

    let sortedAliases = getSortedAliases();

    for (const [alias, url] of sortedAliases) {
      const usage = currentUsage[alias] || 0;
      const div = document.createElement("div");
      div.className = "alias-entry";
      div.innerHTML = `
        <div class="alias-info">
          <div class="alias-name" contenteditable="true" data-alias="${alias}">${alias}</div>
          <div class="alias-url" contenteditable="true" data-alias="${alias}">${url}</div>
          <div class="alias-usage">Used ${usage} times</div>
          <div class="alias-usage">Last used: ${describeLastUse(alias)}</div>
        </div>
        <div class="alias-actions">
          <button data-alias="${alias}" class="test-btn">Test</button>
          <button data-alias="${alias}" class="delete-btn danger-btn">Delete</button>
        </div>
      `;
      aliasList.appendChild(div);
    }

    addAliasEventListeners();
  }

  function describeLastUse(alias) {
    const day = usageHistory.lastUsed(currentHistory, alias);
    if (day) return formatDay(day, { dateStyle: "medium" });
    // Uses from before the history existed, or too long ago, have no date
    return currentUsage[alias] ? "no date saved" : "never";
  }

  // The time makes the browser read the day as local time, not UTC
  function formatDay(day, options) {
    return new Date(`${day}T00:00`).toLocaleDateString(undefined, options);
  }

  function getSortedAliases() {
    const entries = Object.entries(currentAliases);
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
        handleAlias(alias, currentAliases, "search", "newBackgroundTab", null);
      });
    });

    // Editable fields
    document.querySelectorAll(".alias-url").forEach((div) => {
      div.addEventListener("blur", (e) => {
        const alias = e.target.getAttribute("data-alias");
        const newUrl = e.target.textContent.trim();
        if (newUrl && newUrl !== currentAliases[alias]) {
          saveEditedAlias(alias, newUrl);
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

  function handleSearch(e) {
    const searchTerm = e.target.value.toLowerCase().trim();

    if (!searchTerm) {
      displayAliases();
      return;
    }

    const filteredAliases = Object.fromEntries(
      Object.entries(currentAliases).filter(([alias, url]) =>
        alias.toLowerCase().includes(searchTerm) ||
        url.toLowerCase().includes(searchTerm)
      )
    );

    // Temporarily update currentAliases for display
    const originalAliases = currentAliases;
    currentAliases = filteredAliases;
    displayAliases();
    currentAliases = originalAliases;
  }

  function handleSort() {
    displayAliases();
  }

  async function saveAlias(event) {
    event.preventDefault();

    const alias = aliasInput.value.trim();
    const url = urlInput.value.trim();

    if (!alias || !url) {
      showNotification("Please fill in both fields.");
      return;
    }

    const aliases = await storage.addAlias(alias, url);
    if (!aliases) {
      showNotification(`Alias "${alias}" already exists.`);
      return;
    }

    aliasInput.value = "";
    urlInput.value = "";
    showUpdatedAliases(aliases);
    showNotification(`Alias "${alias}" added successfully!`);
  }

  // Refresh everything on the page that depends on the aliases
  function showUpdatedAliases(aliases) {
    currentAliases = aliases;
    displayAliases();
    updateStatistics();
    collectionEditor.render();
  }

  async function saveEditedAlias(alias, newUrl) {
    currentAliases = await storage.updateAliasUrl(alias, newUrl);
    showNotification(`Alias "${alias}" updated!`);
  }

  async function deleteAlias(alias) {
    if (await showConfirm(`Are you sure you want to delete the alias "${alias}"?`)) {
      showUpdatedAliases(await storage.deleteAlias(alias));
      showNotification(`Alias "${alias}" deleted!`);
    }
  }

  async function renameAlias(oldAlias, newAlias) {
    const { aliases, aliasUsage } = await storage.renameAlias(oldAlias, newAlias);
    currentUsage = aliasUsage;
    currentHistory = await usageHistory.loadHistory();
    showUpdatedAliases(aliases);
    showNotification(`Alias renamed from "${oldAlias}" to "${newAlias}"!`);
  }

  async function loadDefaults() {
    if (await showConfirm("This will add default aliases. Existing aliases will not be overwritten. Continue?")) {
      const { aliases, addedCount } = await storage.addDefaultAliases();
      showUpdatedAliases(aliases);
      showNotification(`Added ${addedCount} default aliases!`);
    }
  }

  async function exportData() {
    currentHistory = await usageHistory.loadHistory();

    const exportData = {
      aliases: currentAliases,
      collections: currentCollections,
      aliasUsage: currentUsage,
      usageHistory: currentHistory,
      exportDate: new Date().toISOString(),
      version: "1.5"
    };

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

        if (!importData.aliases && !importData.collections) {
          showNotification("Invalid backup file format.");
          return;
        }

        const confirmMessage = `Import data from backup?\n\n` +
          `Aliases: ${Object.keys(importData.aliases || {}).length}\n` +
          `Collections: ${Object.keys(importData.collections || {}).length}\n` +
          `Export Date: ${importData.exportDate || 'Unknown'}\n\n` +
          `This will merge with existing data.`;

        if (await showConfirm(confirmMessage)) {
          // Merge aliases
          Object.assign(currentAliases, importData.aliases || {});
          Object.assign(currentCollections, importData.collections || {});
          Object.assign(currentUsage, importData.aliasUsage || {});
          currentHistory = await usageHistory.importHistory(importData.usageHistory);

          chrome.storage.sync.set({
            aliases: currentAliases,
            collections: currentCollections,
            aliasUsage: currentUsage
          }, () => {
            displayAliases();
            displayCollections();
            updateStatistics();
            collectionEditor.render();
            showNotification("Data imported successfully!");
          });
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
    chrome.storage.sync.set({ searchTrigger: trigger }, () => {
      showNotification(`Search trigger word set to '${trigger}'!`);
    });
  }

  function saveEditedCollection(collectionName, newAliases) {
    currentCollections[collectionName] = newAliases;
    chrome.storage.sync.set({ collections: currentCollections }, () => {
      showNotification(`Collection '${collectionName}' updated!`);
    });
  }

  async function renameCollection(oldName, newName) {
    currentCollections[newName] = currentCollections[oldName];
    delete currentCollections[oldName];
    currentHistory = await usageHistory.renameInHistory("collections", oldName, newName);

    chrome.storage.sync.set({ collections: currentCollections }, () => {
      displayCollections();
      updateStatistics();
      showNotification(`Collection renamed from "${oldName}" to "${newName}"!`);
    });
  }

  function displayCollections() {
    collectionsList.innerHTML = "";
    const entries = Object.entries(currentCollections);

    if (!entries.length) {
      collectionsList.innerHTML = '<div class="empty-state">No collections yet.</div>';
      return;
    }

    for (const [name, aliasesStr] of entries) {
      const div = document.createElement("div");
      div.className = "collection-entry";
      div.innerHTML = `
        <div class="collection-info">
          <div class="collection-name editable" contenteditable="true" data-collection="${name}" title="Click to edit collection name">${name}</div>
          <div class="collection-aliases editable" contenteditable="true" data-collection="${name}" title="Click to edit collection aliases">${aliasesStr}</div>
        </div>
        <div class="collection-actions">
          <button data-collection="${name}" class="test-collection-btn">Test</button>
          <button data-collection="${name}" class="delete-collection-btn danger-btn">Delete</button>
        </div>
      `;
      collectionsList.appendChild(div);
    }

    addCollectionEventListeners();
  }

  async function addCollectionEventListeners() {
    document.querySelectorAll(".delete-collection-btn").forEach((button) => {
      button.addEventListener("click", async (e) => {
        const name = e.target.getAttribute("data-collection");
        if (await showConfirm(`Delete collection '${name}'?`)) {
          currentCollections = await storage.deleteCollection(name);
          displayCollections();
          updateStatistics();
          showNotification(`Collection '${name}' deleted!`);
        }
      }
      );
  });

document.querySelectorAll(".test-collection-btn").forEach((button) => {
  button.addEventListener("click", async (e) => {
    const name = e.target.getAttribute("data-collection");
    const collection = currentCollections[name];
    usageHistory.recordUse("collections", name);

    try {
      const websites = collection.split(",");
      // open each website in a new tab
      for (const website of websites) {
        await handleAlias(website.trim(), currentAliases, "search", "newBackgroundTab", null);
      }
      showNotification(`Opened collection '${name}'`);
    } catch (error) {
      console.error('Error opening collection:', error);
      showNotification(`Error opening collection: ${error.message}`);
    }
  });
});

// Editable collection name fields
document.querySelectorAll(".collection-name").forEach((div) => {
  div.addEventListener("blur", (e) => {
    const oldName = e.target.getAttribute("data-collection");
    const newName = e.target.textContent.trim();
    if (!newName || newName === oldName) return;
    if (currentCollections[newName]) {
      showNotification(`Collection "${newName}" already exists.`);
      e.target.textContent = oldName;
      return;
    }
    renameCollection(oldName, newName);
  });
});

// Editable collection aliases fields
document.querySelectorAll(".collection-aliases").forEach((div) => {
  div.addEventListener("blur", (e) => {
    const collectionName = e.target.getAttribute("data-collection");
    const newAliases = e.target.textContent.trim();
    if (newAliases && newAliases !== currentCollections[collectionName]) {
      saveEditedCollection(collectionName, newAliases);
    }
  });
});
  }

function updateStatistics() {
  totalAliasesSpan.textContent = Object.keys(currentAliases).length;
  totalCollectionsSpan.textContent = Object.keys(currentCollections).length;

  const mostUsed = Object.entries(currentUsage)
    .sort((a, b) => b[1] - a[1])[0];

  mostUsedAliasSpan.textContent = mostUsed ?
    `${mostUsed[0]} (${mostUsed[1]} times)` :
    "None";

  displayUsageChart();
  displayTopCollections();
}

function displayUsageChart() {
  const days = usageHistory.usesPerDay(currentHistory, Number(historyRangeSelect.value));
  const highest = Math.max(1, ...days.map(({ count }) => count));
  const total = days.reduce((sum, { count }) => sum + count, 0);
  historyTotalSpan.textContent = `${total} ${total === 1 ? "use" : "uses"}`;

  historyChart.classList.toggle("month", days.length > 7);
  historyChart.replaceChildren(...days.map(({ day, count }, index) => {
    const column = document.createElement("li");
    column.title = `${formatDay(day, { dateStyle: "medium" })}: ${count}`;

    const number = document.createElement("span");
    number.textContent = count || "";

    const bar = document.createElement("div");
    bar.className = "history-bar";
    bar.style.height = `${(count / highest) * 100}px`;

    // 30 dates do not fit next to each other, so show one per week, ending today
    const date = document.createElement("span");
    date.className = "history-date";
    if (days.length <= 7 || (days.length - 1 - index) % 7 === 0) {
      date.textContent = formatDay(day, { day: "numeric", month: "short" });
    }

    column.append(number, bar, date);
    return column;
  }));
  historyChart.scrollLeft = historyChart.scrollWidth; // show today first in a narrow window
}

function displayTopCollections() {
  const top = usageHistory.mostUsedCollections(currentHistory, Object.keys(currentCollections));
  topCollectionsList.replaceChildren(...top.map(({ name, count }) => {
    const item = document.createElement("li");
    item.textContent = `${name} (${count} ${count === 1 ? "time" : "times"})`;
    return item;
  }));
  if (!top.length) topCollectionsList.textContent = "None";
}

async function resetUsage() {
  if (await showConfirm("Reset all usage statistics? This cannot be undone.")) {
    currentHistory = await usageHistory.clearHistory();
    chrome.storage.sync.set({ aliasUsage: {} }, () => {
      currentUsage = {};
      displayAliases();
      updateStatistics();
      showNotification("Usage statistics reset!");
    });
  }
}

async function resetAllData() {
  const confirmText = "DELETE ALL DATA";
  const userInput = prompt(
    `This will delete ALL aliases, collections, and settings!\n\n` +
    `Type "${confirmText}" to confirm this action:`
  );

  if (userInput === confirmText) {
    currentHistory = await usageHistory.clearHistory();
    chrome.storage.sync.clear(() => {
      currentAliases = {};
      currentCollections = {};
      currentUsage = {};

      displayAliases();
      displayCollections();
      updateStatistics();
      collectionEditor.clear();
      loadSettings({});

      showNotification("All data has been reset!");
    });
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

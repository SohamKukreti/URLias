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
  const collectionForm = document.getElementById("collection-form");
  const collectionNameInput = document.getElementById("collection-name");
  const collectionAliasesInput = document.getElementById(
    "collection-aliases-input",
  );
  const collectionAliasesHidden = document.getElementById("collection-aliases");
  const collectionsList = document.getElementById("collections-list");

  let selectedAliases = [];
  let collections = {};

  function renderHashtagInput() {
    collectionAliasesInput.innerHTML = "";
    selectedAliases.forEach((alias, idx) => {
      const tag = document.createElement("span");
      tag.className = "hashtag-tag";
      tag.textContent = alias;
      if (idx === 0 && currentAliases[alias]) {
        tag.title = "Recommended: This matches a saved alias.";
        tag.style.borderColor = "#33ff33";
        tag.style.boxShadow = "0 0 4px #33ff33";
      }
      const remove = document.createElement("span");
      remove.className = "remove-tag";
      remove.textContent = "×";
      remove.addEventListener("click", (e) => {
        e.stopPropagation();
        selectedAliases = selectedAliases.filter((a) => a !== alias);
        renderHashtagInput();
        updateHiddenAliases();
      });
      tag.appendChild(remove);
      collectionAliasesInput.appendChild(tag);
    });
    // Add input for searching/adding aliases
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = selectedAliases.length
      ? "Click to add alias..."
      : "Type alias name...";
    input.autocomplete = "off";
    input.addEventListener("input", function () {
      showAliasSuggestions(this.value);
      if (selectedAliases.length === 0 && currentAliases[this.value.trim()]) {
        this.style.borderColor = "#33ff33";
        this.title = "Recommended: This matches a saved alias.";
      } else {
        this.style.borderColor = "var(--terminal-text-dim)";
        this.title = "";
      }
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && this.value.trim()) {
        e.preventDefault();
        addAliasTag(this.value.trim());
        this.value = "";
        hideAliasSuggestions();
      } else if (
        e.key === "Backspace" &&
        !this.value &&
        selectedAliases.length
      ) {
        selectedAliases.pop();
        renderHashtagInput();
        updateHiddenAliases();
      }
    });
    input.addEventListener("focus", function () {
      showAliasSuggestions(this.value);
    });
    input.addEventListener("blur", function () {
      setTimeout(hideAliasSuggestions, 100);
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

  // Alias suggestions dropdown
  let suggestionsDropdown = null;
  function showAliasSuggestions(query) {
    hideAliasSuggestions();
    if (!query) return;
    const suggestions = Object.keys(currentAliases).filter(
      (a) =>
        a.toLowerCase().includes(query.toLowerCase()) &&
        !selectedAliases.includes(a),
    );
    if (!suggestions.length) return;
    suggestionsDropdown = document.createElement("div");
    suggestionsDropdown.className = "hashtag-suggestions";
    suggestionsDropdown.style.position = "absolute";
    suggestionsDropdown.style.background = "var(--terminal-bg)";
    suggestionsDropdown.style.border = "1px solid var(--terminal-text-dim)";
    suggestionsDropdown.style.zIndex = 10;
    suggestionsDropdown.style.marginTop = "2px";
    suggestionsDropdown.style.left = 0;
    suggestionsDropdown.style.right = 0;
    suggestions.forEach((alias) => {
      const item = document.createElement("div");
      item.textContent = alias;
      item.className = "hashtag-suggestion-item";
      item.style.padding = "4px 8px";
      item.style.cursor = "pointer";
      item.addEventListener("mousedown", function (e) {
        e.preventDefault();
        const input = collectionAliasesInput.querySelector("input");
        if (input) {
          input.value = alias;
          input.focus();
          input.setSelectionRange(alias.length, alias.length);
        }
        hideAliasSuggestions();
      });
      suggestionsDropdown.appendChild(item);
    });
    collectionAliasesInput.appendChild(suggestionsDropdown);
  }
  function hideAliasSuggestions() {
    if (suggestionsDropdown && suggestionsDropdown.parentNode) {
      suggestionsDropdown.parentNode.removeChild(suggestionsDropdown);
    }
    suggestionsDropdown = null;
  }

  collectionForm.addEventListener("submit", async function (e) {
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
      const input = collectionAliasesInput.querySelector("input");
      if (!input) renderHashtagInput();
      else if (document.activeElement === input) showAliasSuggestions(input.value);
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

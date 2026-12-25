import { updateMap } from "./storage.js";
import { save } from "./editor.js";

/* ---------- collection editor, used by the popup and the options page ---------- */

// Sets up the "new collection" form. Both pages use the same element ids.
//   getAliases:      returns the saved aliases, used for suggestions
//   notify:          shows a message on the page
//   addPlaceholder:  input hint shown once at least one alias is added
//   highlightSaved:  highlight the first alias if it matches a saved one
export function createCollectionEditor({
  getAliases,
  notify,
  addPlaceholder = "Add another alias...",
  highlightSaved = false
}) {
  const form = document.getElementById("collection-form");
  const nameInput = document.getElementById("collection-name");
  const aliasesInput = document.getElementById("collection-aliases-input");
  const aliasesHidden = document.getElementById("collection-aliases");

  let selectedAliases = [];
  let suggestionsDropdown = null;

  function renderHashtagInput(focusInput = false) {
    aliasesInput.innerHTML = "";
    const aliases = getAliases();
    selectedAliases.forEach((alias, idx) => {
      const tag = document.createElement("span");
      tag.className = "hashtag-tag";
      tag.textContent = alias;
      if (highlightSaved && idx === 0 && Object.hasOwn(aliases, alias)) {
        tag.title = "Recommended: This matches a saved alias.";
        tag.style.borderColor = "#33ff33";
        tag.style.boxShadow = "0 0 4px #33ff33";
      }
      const remove = document.createElement("span");
      remove.className = "remove-tag";
      remove.textContent = "×";
      remove.addEventListener("click", (e) => {
        e.stopPropagation();
        setSelectedAliases(selectedAliases.filter((a) => a !== alias));
      });
      tag.appendChild(remove);
      aliasesInput.appendChild(tag);
    });
    const input = createAliasInput();
    aliasesInput.appendChild(input);
    if (focusInput) input.focus();
  }

  // Text input for searching/adding aliases
  function createAliasInput() {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = selectedAliases.length ? addPlaceholder : "Type alias name...";
    input.autocomplete = "off";
    input.addEventListener("input", function () {
      showAliasSuggestions(this.value);
      if (!highlightSaved) return;
      if (selectedAliases.length === 0 && Object.hasOwn(getAliases(), this.value.trim())) {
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
      } else if (e.key === "Backspace" && !this.value && selectedAliases.length) {
        setSelectedAliases(selectedAliases.slice(0, -1), true);
      }
    });
    input.addEventListener("focus", function () {
      showAliasSuggestions(this.value);
    });
    input.addEventListener("blur", function () {
      setTimeout(hideAliasSuggestions, 100);
    });
    return input;
  }

  function addAliasTag(alias) {
    if (!selectedAliases.includes(alias)) {
      setSelectedAliases([...selectedAliases, alias], true);
    }
  }

  function setSelectedAliases(aliases, focusInput = false) {
    selectedAliases = aliases;
    aliasesHidden.value = selectedAliases.join(",");
    renderHashtagInput(focusInput);
  }

  // Alias suggestions dropdown
  function showAliasSuggestions(query) {
    hideAliasSuggestions();
    if (!query) return;
    const suggestions = Object.keys(getAliases()).filter(
      (a) => a.toLowerCase().includes(query.toLowerCase()) && !selectedAliases.includes(a)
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
        const input = aliasesInput.querySelector("input");
        if (input) {
          input.value = alias;
          input.focus();
          input.setSelectionRange(alias.length, alias.length);
        }
        hideAliasSuggestions();
      });
      suggestionsDropdown.appendChild(item);
    });
    aliasesInput.appendChild(suggestionsDropdown);
  }

  function hideAliasSuggestions() {
    if (suggestionsDropdown) {
      suggestionsDropdown.remove();
      suggestionsDropdown = null;
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      notify("Collection name required");
      return;
    }
    if (!selectedAliases.length) {
      notify("Add at least one alias to the collection");
      return;
    }
    const commands = selectedAliases.join(",");
    if (await save(updateMap("collections", (items) => items.set(name, commands)),
      notify, `Collection '${name}' saved!`)) {
      nameInput.value = "";
      setSelectedAliases([]);
    }
  });

  renderHashtagInput();

  return {
    render: renderHashtagInput,
    refreshSuggestions: () => {
      const input = aliasesInput.querySelector("input");
      if (!input) renderHashtagInput();
      else if (document.activeElement === input) showAliasSuggestions(input.value);
    },
    clear: () => setSelectedAliases([])
  };
}

import { getMostFrequentlyUsedAliases, getSortedAliases, handleAlias, handleCollection, loadStorageData } from "./utility.js";
import { withStorageLock } from "./storage.js";

  // Debounce function for omnibox suggestions
  let suggestionTimeout = null;
  const SUGGESTION_DELAY = 150; // milliseconds

/* ---------- entry point for the extension ---------- */

// Handle omnibox suggestions

browser.omnibox.setDefaultSuggestion({ description: "Navigate to a site using an alias." });

browser.omnibox.onInputChanged.addListener((text, suggest) => {
  // Clear previous timeout
  if (suggestionTimeout) {
    clearTimeout(suggestionTimeout);
  }
  
  // Debounce suggestions to reduce processing
  suggestionTimeout = setTimeout(async () => {
    try {
      const { aliases, collections, aliasUsage } = await loadStorageData();
      
      const suggestions = [];
      const searchTerm = text.toLowerCase().trim();
      
      if (searchTerm === "") {
        // When user types "go" (empty search term), show most frequently used aliases first
        const mostUsedAliases = getMostFrequentlyUsedAliases(aliases, aliasUsage, 5);
        
        // Add most frequently used aliases first
        for (const aliasData of mostUsedAliases) {
          suggestions.push({
            content: `${aliasData.name}`,
            description: `${aliasData.name} → ${aliasData.url} (used ${aliasData.usage} times)`
          });
        }
        
        // Add remaining aliases
        for (const [alias, url] of Object.entries(aliases)) {
          if (!mostUsedAliases.find(a => a.name === alias)) {
            suggestions.push({
              content: `${alias}`,
              description: `${alias} → ${url}`
            });
          }
        }
        
        // Add collections
        for (const [collectionName, aliasesStr] of Object.entries(collections)) {
          const aliasList = aliasesStr.split(',').slice(0, 3).join(', ');
          const moreText = aliasesStr.split(',').length > 3 ? '...' : '';
          suggestions.push({
            content: `${collectionName}`,
            description: `Collection: ${collectionName} (${aliasList}${moreText})`
          });
        }
      } else {
        // When user types something, show matching aliases and collections
        // Use pre-computed sorted aliases for better performance
        const sortedAliases = getSortedAliases(aliases, aliasUsage);
        
        for (const { alias, url, usage: usageCount } of sortedAliases) {
          if (alias.toLowerCase().includes(searchTerm)) {
            const description = usageCount > 0 
              ? `${alias} → ${url} (used ${usageCount} times)`
              : `${alias} → ${url}`;
            
            suggestions.push({
              content: `${alias}`,
              description: description
            });
          }
        }
        
        for (const [collectionName, aliasesStr] of Object.entries(collections)) {
          if (collectionName.toLowerCase().includes(searchTerm)) {
            const aliasList = aliasesStr.split(',').slice(0, 3).join(', ');
            const moreText = aliasesStr.split(',').length > 3 ? '...' : '';
            suggestions.push({
              content: `${collectionName}`,
              description: `Collection: ${collectionName} (${aliasList}${moreText})`
            });
          }
        }
      }
      
      // Limit suggestions to 10 items
      suggest(suggestions.slice(0, 10));
    } catch (error) {
      console.error("Error generating suggestions:", error);
      suggest([]);
    }
  }, SUGGESTION_DELAY);
});

browser.omnibox.onInputEntered.addListener(async (text, disposition) => {
  try {
    const { aliases, searchTrigger, collections } = await loadStorageData();
    const aliasKey = text.trim().split(/\s+/)[0];
    const { id: windowId } = await browser.windows.getCurrent();

    if (!Object.hasOwn(aliases, aliasKey) && Object.hasOwn(collections, aliasKey)) {
      await handleCollection(collections[aliasKey], aliases, searchTrigger, windowId);
    } else {
      await handleAlias(text, aliases, searchTrigger, disposition, windowId);
    }
  } catch (error) {
    console.error("Error handling omnibox input:", error);
  }
});

// Command shortcuts for quick access to most-used aliases.
const commandMap = { "quick-alias-1": 0, "quick-alias-2": 1, "quick-alias-3": 2 };
browser.commands.onCommand.addListener(async (command) => {
  if (!Object.hasOwn(commandMap, command)) return;
  const index = commandMap[command];
  try {
    const { aliases, aliasUsage, searchTrigger } = await loadStorageData();
    const target = getMostFrequentlyUsedAliases(aliases, aliasUsage, 3)[index];
    if (!target) return;
    await handleAlias(target.name, aliases, searchTrigger, "currentTab");
  } catch (error) {
    console.error("Error handling shortcut command:", error);
  }
});

// Save unsaved popup URL edits when the popup closes before its blur save finishes.
browser.runtime.onConnect.addListener((port) => {
  if (port.name !== "popup-url-edits") return;
  let pending = {};
  port.onMessage.addListener((edits) => {
    pending = edits && typeof edits === "object" ? edits : {};
  });
  port.onDisconnect.addListener(async () => {
    const edits = Object.entries(pending);
    if (!edits.length) return;
    try {
      await withStorageLock(async () => {
        const { aliases = {} } = await browser.storage.sync.get({ aliases: {} });
        let changed = false;
        for (const [alias, url] of edits) {
          // Skip aliases deleted or renamed in the meantime.
          if (typeof url === "string" && url && Object.hasOwn(aliases, alias) && aliases[alias] !== url) {
            aliases[alias] = url;
            changed = true;
          }
        }
        if (changed) await browser.storage.sync.set({ aliases });
      });
    } catch (error) {
      console.error("Error saving pending popup URL edits:", error);
    }
  });
});

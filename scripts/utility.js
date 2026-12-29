import { resolveAlias } from "./url.js";
import { recordUse } from "./usageHistory.js";

/* ---------- performance optimizations ---------- */

// Cache for storage data to reduce API calls
let storageCache = {
    aliases: {},
    collections: {},
    aliasUsage: {},
    searchTrigger: "search",
    lastUpdated: 0
  };
  
  // Cache expiration time (5 minutes)
  const CACHE_EXPIRY = 5 * 60 * 1000;
    
  // Load storage data with caching
  export async function loadStorageData() {
    const now = Date.now();
    
    // Return cached data if still valid
    if (now - storageCache.lastUpdated < CACHE_EXPIRY) {
      return storageCache;
    }
    
    try {
      const data = await chrome.storage.sync.get([
        "aliases", 
        "collections", 
        "aliasUsage", 
        "searchTrigger"
      ]);
      
      // Update cache
      storageCache = {
        aliases: data.aliases || {},
        collections: data.collections || {},
        aliasUsage: data.aliasUsage || {},
        searchTrigger: data.searchTrigger || "search",
        lastUpdated: now
      };
      
      return storageCache;
    } catch (error) {
      console.error("Error loading storage data:", error);
      return storageCache; // Return stale cache on error
    }
  }
  
  // Invalidate cache when storage changes
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.aliases || changes.collections || changes.aliasUsage || changes.searchTrigger) {
      storageCache.lastUpdated = 0; // Force cache refresh
    }
  });
  
/* ---------- usage tracking ---------- */

export async function incrementAliasUsage(aliasName) {
    recordUse("aliases", aliasName); // not awaited, so the alias opens right away

    try {
      // Update cache immediately for better UX
      storageCache.aliasUsage[aliasName] = (storageCache.aliasUsage[aliasName] || 0) + 1;
      
      // Save to storage asynchronously (don't await)
      chrome.storage.sync.get("aliasUsage", (data) => {
        const usage = data.aliasUsage || {};
        usage[aliasName] = storageCache.aliasUsage[aliasName];
        chrome.storage.sync.set({ aliasUsage: usage });
      });
    } catch (error) {
      console.error("Error incrementing alias usage:", error);
    }
  }
  
  /* ---------- alias handling ---------- */

  export function getMostFrequentlyUsedAliases(aliases, usage, limit = 5) {
    // Create array of aliases with their usage counts
    const aliasesWithUsage = Object.keys(aliases).map(alias => ({
      name: alias,
      url: aliases[alias],
      usage: usage[alias] || 0
    }));
    
    // Sort by usage count (descending) and return top aliases
    return aliasesWithUsage
      .sort((a, b) => b.usage - a.usage)
      .slice(0, limit);
  }
  
  // Pre-compute sorted aliases for better performance
  let sortedAliasesCache = [];
  let lastSortTime = 0;
  
  export function getSortedAliases(aliases, usage) {
    const now = Date.now();
    
    // Return cached sorted aliases if recent
    if (now - lastSortTime < 1000 && sortedAliasesCache.length > 0) {
      return sortedAliasesCache;
    }
    
    // Create and sort aliases
    sortedAliasesCache = Object.entries(aliases).map(([alias, url]) => ({
      alias,
      url,
      usage: usage[alias] || 0
    })).sort((a, b) => b.usage - a.usage);
    
    lastSortTime = now;
    return sortedAliasesCache;
  }
  
  // disposition is "currentTab", "newForegroundTab" or "newBackgroundTab", as in the omnibox API
  export async function handleAlias(text, aliases, searchTrigger, disposition = "currentTab", windowId = null) {
    const { aliasKey, url } = resolveAlias(text, aliases, searchTrigger);
    if (aliasKey) {
      incrementAliasUsage(aliasKey);
    }

    if (disposition === "currentTab") {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const currentTab = tabs[0];
        if (currentTab && currentTab.id) {
          chrome.tabs.update(currentTab.id, { url });
        } else {
          chrome.tabs.create({ url });
        }
      });
    } else {
      // Open a new tab in the correct window
      const createProps = { url, active: disposition === "newForegroundTab" };
      if (windowId !== null) createProps.windowId = windowId;
      chrome.tabs.create(createProps);
    }
  }
  
  export async function handleCollection(name, collection, aliases, searchTrigger, windowId) {
    recordUse("collections", name);

    const websites = collection.split(",");
    // open each website in a new tab
    for (const website of websites){
      await handleAlias(website, aliases, searchTrigger, "newBackgroundTab", windowId);
    }
  }

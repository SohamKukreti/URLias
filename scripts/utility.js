import { updateMap } from "./storage.js";
import { resolveAlias } from "./url.js";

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
      const data = await browser.storage.sync.get([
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
  browser.storage.onChanged.addListener((changes) => {
    if (changes.aliases || changes.collections || changes.aliasUsage || changes.searchTrigger) {
      storageCache.lastUpdated = 0; // Force cache refresh
      sortedAliasesCache = [];
    }
  });
  
/* ---------- usage tracking ---------- */

export async function incrementAliasUsage(aliasName) {
    try {
      await updateMap("aliasUsage", (usage) => {
        usage.set(aliasName, (usage.get(aliasName) || 0) + 1);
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
      usage: Object.hasOwn(usage, alias) ? usage[alias] : 0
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
      usage: Object.hasOwn(usage, alias) ? usage[alias] : 0
    })).sort((a, b) => b.usage - a.usage);
    
    lastSortTime = now;
    return sortedAliasesCache;
  }
  
  export async function handleAlias(text, aliases, searchTrigger, disposition = "currentTab", windowId = null) {
    const { aliasKey, url } = resolveAlias(text, aliases, searchTrigger);
    if (aliasKey) {
      await incrementAliasUsage(aliasKey);
    }

    if (disposition === "currentTab") {
      await browser.tabs.update({ url });
    } else {
      const createProps = { url, active: disposition === "newForegroundTab" };
      if (windowId !== null) createProps.windowId = windowId;
      await browser.tabs.create(createProps);
    }
  }

  export async function handleCollection(collection, aliases, searchTrigger, windowId) {
    const websites = collection.split(",");
    // open each website in a new tab
    for (const website of websites) {
      if (!website.trim()) continue;
      await handleAlias(website, aliases, searchTrigger, "newBackgroundTab", windowId);
    }
  }

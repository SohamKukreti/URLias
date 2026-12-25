import { locks } from "node:worker_threads";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defaultAliases } from "../scripts/builtIns.js";
import { addAlias, loadDefaultAliases, mergeBackup, renameAlias } from "../scripts/storage.js";
import { bindEdits, save, waitForRow } from "../scripts/editor.js";
import { resolveAlias } from "../scripts/url.js";

let state;
let sync;

beforeEach(() => {
  state = {
    aliases: { gh: "github.com", docs: "example.org" },
    collections: { work: "gh, gh find gh, docs gh, gh2, gh path" },
    aliasUsage: { gh: 4, docs: 1 }
  };
  sync = {
    get: async (defaults) => structuredClone({ ...defaults, ...state }),
    set: vi.fn(async (values) => Object.assign(state, values))
  };
  vi.stubGlobal("navigator", { locks });
  vi.stubGlobal("browser", { storage: { sync } });
});

afterEach(() => vi.unstubAllGlobals());

it("renames commands and usage in one write without changing arguments", async () => {
  await renameAlias("gh", "git");
  expect(sync.set).toHaveBeenCalledTimes(1);
  expect(state).toEqual({
    aliases: { git: "github.com", docs: "example.org" },
    collections: { work: "git, git find gh, docs gh, gh2, git path" },
    aliasUsage: { git: 4, docs: 1 }
  });
});

it("does not overwrite a name already added in another window", async () => {
  await expect(renameAlias("gh", "docs")).rejects.toThrow("already exists");
  expect(sync.set).not.toHaveBeenCalled();
});

it("merges backups with the latest aliases and preserves other keys", async () => {
  const backup = { aliases: { saved: "example.com" } };
  await addAlias("new", "example.net");
  await mergeBackup(backup);
  expect(state.aliases).toMatchObject({ new: "example.net", saved: "example.com" });
  expect(sync.set.mock.lastCall[0]).toEqual({ aliases: state.aliases });
});

it.each([
  { aliases: ["bad"] },
  { aliases: { bad: 1 } },
  { collections: { bad: null } },
  { aliases: {}, aliasUsage: { gh: -1 } }
])("rejects malformed backup data %j before writing", async (backup) => {
  await expect(mergeBackup(backup)).rejects.toThrow("Invalid");
  expect(sync.set).not.toHaveBeenCalled();
});

it("reports failed writes without reporting success", async () => {
  const notify = vi.fn();
  sync.set.mockRejectedValueOnce(new Error("Quota exceeded"));
  expect(await save(addAlias("new", "example.net"), notify, "Saved")).toBe(false);
  expect(notify.mock.calls).toEqual([["Could not save: Quota exceeded"]]);
  expect(state.aliases).not.toHaveProperty("new");
});

it("only resolves saved aliases", () => {
  expect(resolveAlias("constructor", {}, "search").aliasKey).toBeUndefined();
});

it("preserves both additions when saves overlap", async () => {
  await Promise.all([addAlias("a", "a.com"), addAlias("b", "b.com")]);
  expect(state.aliases).toMatchObject({ a: "a.com", b: "b.com" });
});

it("counts only newly added defaults and preserves customized URLs", async () => {
  const names = Object.keys(defaultAliases);
  state.aliases = { [names[0]]: "custom.example" };
  const notify = vi.fn();
  await save(loadDefaultAliases(), notify, (count) => `Added ${count} default aliases!`);
  expect(notify).toHaveBeenCalledWith(`Added ${names.length - 1} default aliases!`);
  expect(state.aliases[names[0]]).toBe("custom.example");
  expect(await loadDefaultAliases()).toBe(0);
});

it.each([
  ["alias", "github.com", "example.org", 'Alias "new" updated!'],
  ["collection", "gh, docs", "docs", "Collection 'new' updated!"]
])("notifies after a queued %s rename and edit using the saved name", async (type, initial, edited, message) => {
  function field(textContent, rename) {
    return Object.assign(new EventTarget(), {
      textContent,
      dataset: { [type]: "old" },
      classList: { contains: (name) => rename && name === type + "-name" }
    });
  }
  const name = field("old", true);
  const value = field(initial, false);
  const row = { querySelectorAll: () => [name, value] };
  const write = vi.fn().mockResolvedValue(undefined);
  const notify = vi.fn();
  bindEdits({ querySelectorAll: () => [row] }, type, notify, write);

  name.textContent = "new";
  name.dispatchEvent(new Event("blur"));
  value.textContent = edited;
  value.dispatchEvent(new Event("blur"));
  await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(2));

  expect(write.mock.calls).toEqual([["old", "new", true], ["new", edited, false]]);
  const label = type === "alias" ? "Alias" : "Collection";
  expect(notify.mock.calls).toEqual([[`${label} renamed from "old" to "new"!`], [message]]);
});

it.each(["my gh", "a,b", ""])("rejects invalid alias name %j in add and rename", async (badName) => {
  await expect(addAlias(badName, "example.com")).rejects.toThrow("Alias name");
  await expect(renameAlias("gh", badName)).rejects.toThrow("Alias name");
  expect(sync.set).not.toHaveBeenCalled();
});

it("allows legacy alias names with spaces or commas in backups", async () => {
  await mergeBackup({
    aliases: { "my site": "https://example.com", "a,b": "https://example.org" },
    aliasUsage: { "my site": 2 }
  });
  expect(state.aliases).toMatchObject({
    "my site": "https://example.com",
    "a,b": "https://example.org"
  });
  expect(state.aliasUsage).toMatchObject({ "my site": 2 });
});

it.each(["", "   "])("rejects blank alias name %j in backups", async (blankName) => {
  await expect(mergeBackup({ aliases: { [blankName]: "example.com" } })).rejects.toThrow("Invalid");
  expect(sync.set).not.toHaveBeenCalled();
});

it("waitForRow returns the saved name after a queued rename finishes", async () => {
  const name = Object.assign(new EventTarget(), {
    textContent: "old",
    dataset: { alias: "old" },
    classList: { contains: (cls) => cls === "alias-name" }
  });
  const button = { dataset: { alias: "old" }, closest: () => row };
  const row = { querySelectorAll: (sel) => (sel === "[contenteditable]" ? [name] : [name, button]) };
  let finishRename;
  const write = vi.fn(() => new Promise((resolve) => { finishRename = resolve; }));
  bindEdits({ querySelectorAll: () => [row] }, "alias", vi.fn(), write);

  name.textContent = "renamed";
  name.dispatchEvent(new Event("blur"));
  const waiting = waitForRow(button, "alias");
  await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  finishRename();
  expect(await waiting).toBe("renamed");
});

it("reads usage counts only from own properties", async () => {
  vi.stubGlobal("browser", { storage: { sync, onChanged: { addListener: vi.fn() } } });
  const { getMostFrequentlyUsedAliases, getSortedAliases } = await import("../scripts/utility.js");
  const aliases = { constructor: "example.com", gh: "github.com" };
  const usage = { gh: 2 };
  expect(getMostFrequentlyUsedAliases(aliases, usage)).toEqual([
    { name: "gh", url: "github.com", usage: 2 },
    { name: "constructor", url: "example.com", usage: 0 }
  ]);
  expect(getSortedAliases(aliases, usage)).toEqual([
    { alias: "gh", url: "github.com", usage: 2 },
    { alias: "constructor", url: "example.com", usage: 0 }
  ]);
});

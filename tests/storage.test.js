import { locks } from "node:worker_threads";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { addAlias, mergeBackup, renameAlias } from "../scripts/storage.js";
import { save } from "../scripts/editor.js";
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

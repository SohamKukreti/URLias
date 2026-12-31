import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveAlias } from "../scripts/url.js";

const gh = "https://github.com";
const docs = "https://example.org";

describe("storage", () => {
  let saved;

  // Like the browser: slow enough for two pages to overlap, and always copies
  beforeEach(() => {
    saved = {};
    const wait = () => new Promise((resolve) => setTimeout(resolve, 2));
    vi.stubGlobal("chrome", {
      storage: {
        onChanged: { addListener: vi.fn() },
        sync: {
          async get(keys) {
            await wait();
            return structuredClone(Object.fromEntries(keys.filter((key) => key in saved).map((key) => [key, saved[key]])));
          },
          async set(data) {
            await wait();
            Object.assign(saved, structuredClone(data));
          },
          async clear() {
            await wait();
            saved = {};
          },
        },
      },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  // Each page loads its own copy of the script
  async function openPage() {
    vi.resetModules();
    return import("../scripts/storage.js");
  }

  it("keeps the changes of two pages that save at the same time", async () => {
    const popup = await openPage();
    const options = await openPage();
    expect(popup).not.toBe(options);

    await Promise.all(Array.from({ length: 10 }, (_, i) => [
      popup.addAlias(`p${i}`, gh),
      options.addAlias(`o${i}`, docs),
      popup.saveCollection(`pc${i}`, ["p0"]),
      options.updateCollection(`oc${i}`, "o0"),
    ]).flat());

    expect(Object.keys(saved.aliases)).toHaveLength(20);
    expect(Object.keys(saved.collections)).toHaveLength(20);
  });

  it("counts every use, even at the same time", async () => {
    const popup = await openPage();
    const background = await openPage();
    await Promise.all(Array.from({ length: 5 }, () => [
      popup.countAliasUse("gh"),
      background.countAliasUse("gh"),
    ]).flat());
    expect(saved.aliasUsage).toEqual({ gh: 10 });
  });

  it("a failed save does not block the next one", async () => {
    const page = await openPage();
    chrome.storage.sync.set = vi.fn(chrome.storage.sync.set).mockRejectedValueOnce(new Error("full"));
    await expect(page.addAlias("gh", gh)).rejects.toThrow("full");
    await page.addAlias("docs", docs);
    expect(saved.aliases).toEqual({ docs });
  });

  it("an import adds to what is saved now, not to what the page loaded earlier", async () => {
    const popup = await openPage();
    const options = await openPage();
    saved = { aliases: { gh, old: docs }, aliasUsage: { gh: 2 } };
    await Promise.all([
      popup.addAlias("new", docs),
      options.importBackup({ aliases: { old: gh }, collections: { work: "gh" } }),
    ]);
    expect(saved).toEqual({
      aliases: { gh, old: gh, new: docs },
      collections: { work: "gh" },
      aliasUsage: { gh: 2 },
    });
  });

  it("renames a collection and ignores one that is gone", async () => {
    const page = await openPage();
    saved = { collections: { work: "gh", home: "docs" } };
    expect(await page.renameCollection("work", "job")).toEqual({ job: "gh", home: "docs" });
    await page.renameCollection("missing", "other");
    expect(saved.collections).toEqual({ job: "gh", home: "docs" });
  });

  it("resets the usage or everything", async () => {
    const page = await openPage();
    saved = { aliases: { gh }, aliasUsage: { gh: 2 } };
    await page.resetUsage();
    expect(saved).toEqual({ aliases: { gh }, aliasUsage: {} });
    await page.resetAll();
    expect(saved).toEqual({});
  });

  it.each(["constructor", "toString", "hasOwnProperty"])("treats %s as a normal name", async (name) => {
    const page = await openPage();
    expect(resolveAlias(name, {}, "search").url).toBe(`https://www.google.com/search?q=${name}`);

    await page.addAlias(name, gh);
    expect(Object.hasOwn(saved.aliases, name)).toBe(true);
    expect(await page.addAlias(name, docs)).toBeNull();
    await page.countAliasUse(name);
    expect(saved.aliasUsage[name]).toBe(1);

    await page.renameAlias(name, "gh");
    expect(saved).toEqual({ aliases: { gh }, aliasUsage: { gh: 1 } });
    expect(await page.renameCollection(name, "gh")).toEqual({});
  });
});

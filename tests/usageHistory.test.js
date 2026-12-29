import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearHistory, importHistory, lastUsed, loadHistory, mostUsedCollections,
  recordUse, renameInHistory, usesPerDay,
} from "../scripts/usageHistory.js";

const copy = (value) => JSON.parse(JSON.stringify(value));

describe("usage history", () => {
  let saved;

  beforeEach(() => {
    saved = {};
    vi.useFakeTimers({ now: new Date(2026, 11, 28, 23, 30), toFake: ["Date"] });
    vi.stubGlobal("chrome", {
      storage: {
        local: {
          get: async () => copy(saved),
          set: async (data) => { Object.assign(saved, copy(data)); },
        },
      },
    });
    // Runs one task after another, like the browser's lock
    let last = Promise.resolve();
    vi.stubGlobal("navigator", {
      locks: { request: (_name, task) => (last = last.then(task, task)) },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("counts uses on the local day, also when several are saved at once", async () => {
    await Promise.all([
      recordUse("aliases", "gh"),
      recordUse("aliases", "gh"),
      recordUse("aliases", "constructor"),
      recordUse("collections", "work"),
    ]);
    vi.setSystemTime(new Date(2026, 11, 29, 0, 5));
    await recordUse("aliases", "gh");
    expect(saved.usageHistory).toEqual({
      "2026-12-28": { aliases: { gh: 2, constructor: 1 }, collections: { work: 1 } },
      "2026-12-29": { aliases: { gh: 1 } },
    });
  });

  it("keeps 90 days including today and deletes older ones", async () => {
    const day = { aliases: { gh: 1 } };
    saved.usageHistory = { "2026-09-29": day, "2026-09-30": day, "2026-12-28": day };
    await loadHistory();
    expect(Object.keys(saved.usageHistory)).toEqual(["2026-09-30", "2026-12-28"]);
  });

  it("does not reject when saving fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    chrome.storage.local.set = () => Promise.reject(new Error("full"));
    await expect(recordUse("aliases", "gh")).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("moves the history of a renamed alias and leaves collections alone", async () => {
    saved.usageHistory = {
      "2026-12-27": { aliases: { gh: 2, hub: 1 }, collections: { gh: 4 } },
      "2026-12-28": { aliases: { docs: 1 } },
    };
    await renameInHistory("aliases", "gh", "hub");
    expect(saved.usageHistory).toEqual({
      "2026-12-27": { aliases: { hub: 3 }, collections: { gh: 4 } },
      "2026-12-28": { aliases: { docs: 1 } },
    });
  });

  it("clears everything", async () => {
    await recordUse("aliases", "gh");
    await clearHistory();
    expect(saved.usageHistory).toEqual({});
  });

  it("merges a backup without counting it twice", async () => {
    saved.usageHistory = { "2026-12-28": { aliases: { gh: 5, docs: 1 } } };
    const backup = {
      "2026-12-27": { aliases: { gh: 1 }, collections: { work: 2 } },
      "2026-12-28": { aliases: { gh: 3, docs: 4 } },
    };
    await importHistory(backup);
    await importHistory(backup);
    expect(saved.usageHistory).toEqual({
      "2026-12-27": { aliases: { gh: 1 }, collections: { work: 2 } },
      "2026-12-28": { aliases: { gh: 5, docs: 4 } },
    });
  });

  it("skips old, future and broken data in a backup", async () => {
    await importHistory({
      "2026-01-01": { aliases: { old: 1 } },
      "2027-01-01": { aliases: { future: 1 } },
      nonsense: { aliases: { gh: 1 } },
      "2026-12-26": null,
      "2026-12-27": { aliases: { text: "<b>", negative: -1, half: 0.5 }, other: { gh: 1 } },
      "2026-12-28": { aliases: { gh: 1 } },
    });
    expect(saved.usageHistory).toEqual({ "2026-12-28": { aliases: { gh: 1 } } });
  });

  it("accepts a backup from before the history existed", async () => {
    saved.usageHistory = { "2026-12-28": { aliases: { gh: 1 } } };
    await importHistory(undefined);
    expect(saved.usageHistory).toEqual({ "2026-12-28": { aliases: { gh: 1 } } });
  });

  it("adds up the uses of each day, oldest first", () => {
    const history = {
      "2026-12-21": { aliases: { gh: 9 } },
      "2026-12-22": { aliases: { gh: 1 } },
      "2026-12-28": { aliases: { gh: 2, docs: 3 }, collections: { work: 7 } },
    };
    const week = usesPerDay(history, 7);
    expect(week).toHaveLength(7);
    expect(week[0]).toEqual({ day: "2026-12-22", count: 1 });
    expect(week[1]).toEqual({ day: "2026-12-23", count: 0 });
    expect(week[6]).toEqual({ day: "2026-12-28", count: 5 });
    expect(usesPerDay(history, 30)[0].day).toBe("2026-11-29");
  });

  it("finds the last day an alias was used", () => {
    const history = {
      "2026-12-28": { aliases: { docs: 1 }, collections: { gh: 1 } },
      "2026-12-20": { aliases: { gh: 1 } },
      "2026-12-02": { aliases: { gh: 1 } },
    };
    expect(lastUsed(history, "gh")).toBe("2026-12-20");
    expect(lastUsed(history, "never")).toBeNull();
  });

  it("lists the most used collections that still exist", () => {
    const history = {
      "2026-12-27": { collections: { work: 1, news: 2, deleted: 9 } },
      "2026-12-28": { collections: { work: 3 } },
    };
    expect(mostUsedCollections(history, ["news", "unused", "work"])).toEqual([
      { name: "work", count: 4 },
      { name: "news", count: 2 },
    ]);
    expect(mostUsedCollections(history, ["news", "work"], 1)).toHaveLength(1);
  });
});

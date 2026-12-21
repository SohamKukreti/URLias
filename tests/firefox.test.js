import { locks } from "node:worker_threads";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const aliases = { gh: "https://github.com", docs: "https://example.org" };

describe("Firefox address bar", () => {
  let enter;
  let usage;

  beforeEach(async () => {
    vi.resetModules();
    usage = { gh: 3 };
    vi.stubGlobal("navigator", { locks });
    vi.stubGlobal("browser", {
      omnibox: {
        setDefaultSuggestion: vi.fn(),
        onInputChanged: { addListener: vi.fn() },
        onInputEntered: { addListener: (listener) => { enter = listener; } }
      },
      storage: {
        onChanged: { addListener: vi.fn() },
        sync: {
          get: async () => ({
            aliases,
            collections: { work: "docs, , gh find two words," },
            searchTrigger: "find",
            aliasUsage: { ...usage }
          }),
          set: async ({ aliasUsage }) => { usage = aliasUsage; }
        }
      },
      windows: { getCurrent: async () => ({ id: 7 }) },
      tabs: { update: vi.fn(), create: vi.fn() }
    });
    await import("../scripts/background.js");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("opens a normal alias in the current tab", async () => {
    await enter("gh", "currentTab");
    expect(browser.tabs.update).toHaveBeenCalledWith({ url: aliases.gh });
    expect(browser.tabs.create).not.toHaveBeenCalled();
    expect(usage.gh).toBe(4);
  });

  it.each([
    ["newForegroundTab", true],
    ["newBackgroundTab", false]
  ])("respects %s", async (disposition, active) => {
    await enter("docs", disposition);
    expect(browser.tabs.create).toHaveBeenCalledWith({ url: aliases.docs, active, windowId: 7 });
    expect(browser.tabs.update).not.toHaveBeenCalled();
  });

  it("opens collection entries in order and counts both uses", async () => {
    await enter("work", "currentTab");
    expect(browser.tabs.create.mock.calls).toEqual([
      [{ url: aliases.docs, active: false, windowId: 7 }],
      [{ url: "https://github.com/search?q=two%20words&type=repositories", active: false, windowId: 7 }]
    ]);
    expect(usage).toEqual({ gh: 4, docs: 1 });
  });
});

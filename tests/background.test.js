import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const gh = "https://github.com";
const docs = "https://example.org";

describe("background script", () => {
  let enter;
  let press;

  beforeEach(async () => {
    vi.resetModules();
    const saved = {
      aliases: { gh, docs },
      collections: { work: "gh,docs" },
      aliasUsage: { docs: 5, gh: 1 },
    };
    vi.stubGlobal("chrome", {
      runtime: {
        onConnect: { addListener: vi.fn() },
      },
      omnibox: {
        setDefaultSuggestion: vi.fn(),
        onInputChanged: { addListener: vi.fn() },
        onInputEntered: { addListener: (listener) => { enter = listener; } },
      },
      commands: { onCommand: { addListener: (listener) => { press = listener; } } },
      storage: {
        onChanged: { addListener: vi.fn() },
        // Like in the browser: a callback if there is one, otherwise a promise
        sync: { get: (keys, done) => (done ? done(saved) : Promise.resolve(saved)), set: vi.fn() },
      },
      windows: { getCurrent: (done) => done({ id: 7 }) },
      tabs: { query: (_query, done) => done([{ id: 3 }]), update: vi.fn(), create: vi.fn() },
    });
    await import("../scripts/background.js");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("opens an alias in the current tab", async () => {
    await enter("gh", "currentTab");
    expect(chrome.tabs.update).toHaveBeenCalledExactlyOnceWith(3, { url: gh });
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });

  it.each([
    ["newForegroundTab", true],
    ["newBackgroundTab", false],
  ])("opens an alias in a %s when the browser asks for one", async (disposition, active) => {
    await enter("gh", disposition);
    expect(chrome.tabs.create).toHaveBeenCalledExactlyOnceWith({ url: gh, active, windowId: 7 });
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });

  it("opens the sites of a collection in background tabs", async () => {
    await enter("work", "currentTab");
    await vi.waitFor(() => expect(chrome.tabs.create).toHaveBeenCalledTimes(2));
    expect(chrome.tabs.create.mock.calls).toEqual([
      [{ url: gh, active: false, windowId: 7 }],
      [{ url: docs, active: false, windowId: 7 }],
    ]);
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });

  it("opens the most used alias in the current tab with a shortcut", async () => {
    await press("quick-alias-1");
    expect(chrome.tabs.update).toHaveBeenCalledExactlyOnceWith(3, { url: docs });
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });
});

import { locks } from "node:worker_threads";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const aliases = { gh: "https://github.com", docs: "https://example.org" };

describe("Firefox address bar", () => {
  let enter;
  let onCommand;
  let onConnect;
  let storedAliases;
  let usage;
  let setSpy;

  beforeEach(async () => {
    vi.resetModules();
    storedAliases = { ...aliases };
    usage = { gh: 3 };
    setSpy = vi.fn(async (values) => {
      if (values.aliases) storedAliases = values.aliases;
      if (values.aliasUsage) usage = values.aliasUsage;
    });
    vi.stubGlobal("navigator", { locks });
    vi.stubGlobal("browser", {
      omnibox: {
        setDefaultSuggestion: vi.fn(),
        onInputChanged: { addListener: vi.fn() },
        onInputEntered: { addListener: (listener) => { enter = listener; } }
      },
      commands: {
        onCommand: { addListener: (listener) => { onCommand = listener; } }
      },
      runtime: {
        onConnect: { addListener: (listener) => { onConnect = listener; } }
      },
      storage: {
        onChanged: { addListener: vi.fn() },
        sync: {
          get: async () => ({
            aliases: { ...storedAliases },
            collections: { work: "docs, , gh find two words," },
            searchTrigger: "find",
            aliasUsage: { ...usage }
          }),
          set: setSpy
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

  it("opens the top-used alias in the current tab on shortcut command", async () => {
    await onCommand("quick-alias-1");
    expect(browser.tabs.update).toHaveBeenCalledWith({ url: aliases.gh });
    expect(browser.tabs.create).not.toHaveBeenCalled();
    expect(usage.gh).toBe(4);
  });

  it("saves pending popup URL edits on port disconnect and ignores missing or inherited keys", async () => {
    let messageHandler;
    let disconnectHandler;
    onConnect({
      name: "popup-url-edits",
      onMessage: { addListener: (fn) => { messageHandler = fn; } },
      onDisconnect: { addListener: (fn) => { disconnectHandler = fn; } }
    });

    messageHandler({
      gh: "https://github.com/new",
      deleted: "https://should-skip.test",
      toString: "https://should-skip-proto.test"
    });
    await disconnectHandler();

    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(storedAliases).toEqual({ gh: "https://github.com/new", docs: "https://example.org" });
  });

  it("does not write on port disconnect when nothing changed", async () => {
    let messageHandler;
    let disconnectHandler;
    onConnect({
      name: "popup-url-edits",
      onMessage: { addListener: (fn) => { messageHandler = fn; } },
      onDisconnect: { addListener: (fn) => { disconnectHandler = fn; } }
    });

    messageHandler({ gh: aliases.gh });
    await disconnectHandler();

    expect(setSpy).not.toHaveBeenCalled();
  });
});

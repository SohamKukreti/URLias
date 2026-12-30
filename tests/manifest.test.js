import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const file = (path) => new URL(`../${path}`, import.meta.url);
const manifest = JSON.parse(readFileSync(file("manifest.json"), "utf8"));

describe("manifest.json", () => {
  it("names one background script for both Chrome and Firefox", () => {
    const { service_worker, scripts } = manifest.background;
    expect(scripts).toEqual([service_worker]);
    expect(existsSync(file(service_worker))).toBe(true);
  });

  it("keeps the Firefox add-on id, because saved aliases belong to it", () => {
    expect(manifest.browser_specific_settings.gecko.id).toBe("URLias@example.com");
  });
});

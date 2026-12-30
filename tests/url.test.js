import { describe, expect, it } from "vitest";
import { buildSearchUrl, hostnameChain, normalizeUrl, resolveAlias, templateFor } from "../scripts/url.js";

describe("normalizeUrl", () => {
  it.each([
    ["github.com/docs", "https://github.com/docs"],
    ["example.org:8443/a", "https://example.org:8443/a"],
    ["localhost:3000", "http://localhost:3000"],
    ["app.localhost/dashboard", "http://app.localhost/dashboard"],
    ["192.168.1.1:8080/admin", "http://192.168.1.1:8080/admin"],
    ["[::1]:3000", "http://[::1]:3000"],
    ["localhost.example.org", "https://localhost.example.org"],
    ["https://localhost:443", "https://localhost:443"],
    ["http://example.org", "http://example.org"],
    ["tel:5551234", "tel:5551234"],
  ])("opens %s as %s", (input, expected) => {
    expect(normalizeUrl(input)).toBe(expected);
  });
});

describe("hostnameChain", () => {
  it("tries the most specific hostname first", () => {
    expect(hostnameChain("en.wikipedia.org")).toEqual(["en.wikipedia.org", "wikipedia.org", "org"]);
  });

  it("keeps a single-label host intact", () => {
    expect(hostnameChain("localhost")).toEqual(["localhost"]);
  });
});

describe("templateFor", () => {
  it("inherits Wikipedia search on language subdomains", () => {
    expect(templateFor("en.wikipedia.org/wiki/JavaScript")).toBe(
      "https://en.wikipedia.org/wiki/Special:Search?search=%s"
    );
  });

  it("prefers Maps over the generic Google template", () => {
    expect(templateFor("https://maps.google.com")).toBe("https://www.google.com/maps/search/%s");
  });

  it("does not match a known domain embedded in an unrelated hostname", () => {
    expect(templateFor("github.com.example.org")).toBeNull();
  });

  it("returns no template for a malformed host", () => {
    expect(templateFor("bad host")).toBeNull();
  });
});

describe("buildSearchUrl", () => {
  it("encodes reserved characters without injecting extra query parameters", () => {
    expect(buildSearchUrl("github.com", "  C++ & a=b?#  ")).toBe(
      "https://github.com/search?q=C%2B%2B%20%26%20a%3Db%3F%23&type=repositories"
    );
  });

  it("encodes Unicode and literal percent signs once", () => {
    expect(buildSearchUrl("www.youtube.com", "café 50%")).toBe(
      "https://www.youtube.com/results?search_query=caf%C3%A9%2050%25"
    );
  });

  it("restricts fallback searches to the alias host without its path or port", () => {
    expect(buildSearchUrl("docs.example.org:8443/start", "quick guide")).toBe(
      "https://www.google.com/search?q=site:docs.example.org+quick%20guide"
    );
  });

  it("opens the normalized home URL for an empty query", () => {
    expect(buildSearchUrl("github.com", "")).toBe("https://github.com");
  });
});

describe("resolveAlias", () => {
  const aliases = { gh: "github.com", docs: "https://example.org/api///", dev: "localhost:3000" };

  it.each([
    ["gh", "https://github.com"],
    ["gh user repo", "https://github.com/user/repo/"],
    ["  gh   user\trepo  ", "https://github.com/user/repo/"],
    ["gh a/b c#d", "https://github.com/a%2Fb/c%23d/"],
    ["gh user search", "https://github.com/user/search/"],
    ["gh search", "https://github.com"],
    ["gh search open source", "https://github.com/search?q=open%20source&type=repositories"],
  ])("resolves '%s' and identifies the alias for usage tracking", (text, url) => {
    expect(resolveAlias(text, aliases, "search")).toEqual({ aliasKey: "gh", url });
  });

  it("preserves the base path and removes duplicate separators", () => {
    expect(resolveAlias("docs v2 users", aliases, "search").url).toBe("https://example.org/api/v2/users/");
  });

  it("keeps local wildcard paths on HTTP", () => {
    expect(resolveAlias("dev login", aliases, "search").url).toBe("http://localhost:3000/login/");
  });

  it("uses the configured search trigger", () => {
    expect(resolveAlias("gh find vitest", aliases, "find").url).toBe(
      "https://github.com/search?q=vitest&type=repositories"
    );
  });

  it("treats the old trigger as a path after customization", () => {
    expect(resolveAlias("gh search vitest", aliases, "find").url).toBe("https://github.com/search/vitest/");
  });

  it("searches the full unknown command without recording alias usage", () => {
    expect(resolveAlias("missing search C++", aliases, "search")).toStrictEqual({
      url: "https://www.google.com/search?q=missing%20search%20C%2B%2B",
    });
  });
});
